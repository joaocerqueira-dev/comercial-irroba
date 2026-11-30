import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractJsonObject } from "@/lib/ai/architect";
import { describeAiError } from "@/lib/ai/errors";
import { getUserTextAi } from "@/lib/ai/providers";
import { sanitizeCustomHtmlBlock } from "@/lib/irroba-blocks/sanitize";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { getPreviewWithBlueprint } from "@/lib/previews/repository";
import { prisma } from "@/lib/db";
import { isValidPrefix, storePrefix } from "@/lib/irroba-blocks/scoped-css";
import { COMPOSITION_RULES_PROMPT } from "@/lib/proposal/rules/composition";
import { TEXT_RULES_PROMPT } from "@/lib/proposal/rules/text";
import { DEFAULT_TASTE, formatTasteForPrompt, loadTaste } from "@/lib/proposal/taste";
import type { StoreBlueprint } from "@/lib/types/blueprint";

export const runtime = "nodejs";
export const maxDuration = 60;

const BodySchema = z.object({
  prompt: z.string().trim().min(3, "Descreva o que deseja gerar (mínimo 3 caracteres).").max(2000),
  currentHtml: z.string().max(40000).optional(),
  sectionTitle: z.string().max(120).optional(),
  prefix: z.string().max(10).optional(),
  widthMode: z.enum(["container", "full"]).optional().default("container"),
  mode: z.enum(["generate", "refine"]).optional().default("generate"),
  themeOverride: z
    .object({
      primary: z.string().max(40).optional(),
      secondary: z.string().max(40).optional(),
      background: z.string().max(40).optional(),
      foreground: z.string().max(40).optional(),
      headingFont: z.string().max(80).optional(),
      bodyFont: z.string().max(80).optional(),
    })
    .optional(),
});

function collectStoreImageHints(bp: StoreBlueprint): string[] {
  const seen = new Set<string>();
  const add = (u?: string) => {
    if (!u || seen.has(u)) return;
    if (u.startsWith("http://") || u.startsWith("https://") || u.startsWith("/api/captures/")) {
      seen.add(u);
    }
  };
  add(bp.sections.hero.imageUrl);
  for (const s of bp.sections.heroSlides) add(s.imageUrl);
  add(bp.sections.secondaryBanner?.imageUrl);
  for (const m of bp.sections.moodBanners) add(m.imageUrl);
  for (const p of bp.products) add(p.imageUrl);
  return Array.from(seen).slice(0, 6);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "ai-html");
  if (limited) return limited;

  let body: z.infer<typeof BodySchema>;
  try {
    const raw = await req.json();
    body = BodySchema.parse(raw);
  } catch (err) {
    const msg =
      err instanceof z.ZodError
        ? err.issues[0]?.message || "Parâmetros inválidos para geração HTML."
        : "JSON inválido na requisição.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  const { id } = await context.params;
  const lookup = await getPreviewWithBlueprint({ id });
  if (lookup.status === "not_found" || !canAccessPreview(user, lookup.preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  if (lookup.status === "no_blueprint") {
    return NextResponse.json({ error: "Blueprint ainda não gerado" }, { status: 400 });
  }
  if (lookup.status === "invalid") {
    return NextResponse.json(
      { error: "O blueprint deste preview está em formato incompatível. Gere o preview novamente." },
      { status: 409 }
    );
  }

  // Quem executa paga: a IA é a do usuário da requisição, não a do dono da proposta
  const textAi = await getUserTextAi(user.id);
  if (!textAi) {
    return NextResponse.json({ error: "Configure sua IA para gerar com IA" }, { status: 400 });
  }

  const bp = lookup.blueprint;
  const theme = {
    primary: body.themeOverride?.primary || bp.theme.primaryBackground,
    secondary: body.themeOverride?.secondary || bp.theme.secondaryBackground,
    background: body.themeOverride?.background || bp.theme.bodyBackground,
    foreground: body.themeOverride?.foreground || bp.theme.bodyForeground,
    headingFont: body.themeOverride?.headingFont || bp.theme.headingFont,
    bodyFont: body.themeOverride?.bodyFont || bp.theme.bodyFont,
  };
  const images = collectStoreImageHints(bp);
  const currentHtmlSnippet = body.currentHtml?.trim() ? body.currentHtml.trim().slice(0, 12000) : "";

  const prefix = isValidPrefix(body.prefix) ? body.prefix : storePrefix(bp.brand.name);
  // O gosto melhora o prompt, mas não pode derrubar a geração
  const taste = await loadTaste(prisma).catch(() => DEFAULT_TASTE);

  const systemPrompt = [
    `Você é um especialista em UI/CRO para e-commerce brasileiro na plataforma Irroba (Tema LIME).`,
    `Sua tarefa é ${body.mode === "refine" && currentHtmlSnippet ? "REFINAR e aprimorar o HTML existente" : "CRIAR um bloco HTML elegante e responsivo"} para a loja "${bp.brand.name}" (nicho: ${bp.brand.niche}, tom: ${bp.brand.tone}).`,
    body.sectionTitle ? `Título atual da seção: "${body.sectionTitle}".` : "",
    ``,
    `Identidade Visual da Loja:`,
    `- Cor primária (destaque/botões): ${theme.primary}`,
    `- Cor secundária: ${theme.secondary}`,
    `- Fundo base: ${theme.background}`,
    `- Texto principal: ${theme.foreground}`,
    `- Fonte títulos: '${theme.headingFont}', sans-serif`,
    `- Fonte corpo: '${theme.bodyFont}', sans-serif`,
    `- Modo de largura: ${body.widthMode === "full" ? "Largura total (full-bleed)" : "Container alinhado (max-width: 1280px, margin: 0 auto)"}`,
    images.length > 0
      ? `- URLs reais de imagens da loja (use somente se fizer sentido no layout): ${images.join(" | ")}`
      : `- Não invente URLs de imagem externas quebradas; use layouts tipográficos com CSS caso não use uma das URLs fornecidas.`,
    ``,
    `Regras do bloco (Conteúdo HTML do tema Lime):`,
    `1. Entregue um bloco autocontido: um único <style> no início e, depois, o HTML semântico. CSS puro, sem bibliotecas.`,
    `2. Toda classe começa por "${prefix}-" e TODO seletor do <style> começa por uma classe .${prefix}-. Nada de html, body, :root, *, #id ou tag solta no início do seletor; sem CSS aninhado. Nomes de @keyframes também começam por ${prefix}-.`,
    `3. PROIBIDO: <script>, <iframe>, <form>, <input>, <link>, atributos on* (onclick, onload...), position:fixed e @font-face.`,
    `4. Cores e fontes pelas variáveis do Lime: var(--primary-background), var(--primary-foreground), var(--secondary-background), var(--secondary-foreground), var(--neutral-background), var(--neutral-foreground), var(--body-background), var(--body-foreground), var(--btn-primary-background), var(--btn-primary-color), var(--title-font-family), var(--text-font-family). Fonte extra só com @import do Google Fonts como primeira linha do <style>.`,
    `5. Responsivo com @media, de 390px a 1440px, sem rolagem lateral. Contraste mínimo de 4.5:1 entre texto e fundo. Foco de teclado visível.`,
    `6. Movimento só em CSS, com @media (prefers-reduced-motion:reduce) desligando tudo. O conteúdo precisa aparecer mesmo sem animação.`,
    ``,
    COMPOSITION_RULES_PROMPT,
    ``,
    TEXT_RULES_PROMPT,
    ``,
    formatTasteForPrompt(taste),
    ``,
    currentHtmlSnippet ? `HTML atual para refinar:\n\`\`\`html\n${currentHtmlSnippet}\n\`\`\`\n` : "",
    `Pedido do usuário:\n"${body.prompt}"`,
    ``,
    `Retorne APENAS um JSON válido com esta estrutura exata:`,
    `{`,
    `  "html": "<style>.${prefix}-bloco{...}</style><section class=\\"${prefix}-bloco\\">...</section>",`,
    `  "summary": "Resumo curto em português do que foi criado ou alterado (até 140 chars)",`,
    `  "suggestedTitle": "Título curto para a seção (até 45 chars)"`,
    `}`,
  ]
    .filter(Boolean)
    .join("\n");

  let rawText: string;
  try {
    const response = await generateText({
      model: textAi.model,
      prompt: systemPrompt,
      abortSignal: AbortSignal.any([req.signal, AbortSignal.timeout(50_000)]),
    });
    rawText = response.text.trim();
  } catch (err) {
    // Só a mensagem fixa vai ao log e ao cliente: o erro cru pode ecoar a chave
    const error = describeAiError(err);
    console.error(`[ai-html] Falha ao gerar HTML (${textAi.provider}): ${error}`);
    return NextResponse.json({ error }, { status: 502 });
  }

  // Falha de parse/sanitização não passa pelo describeAiError (o texto da IA não é erro do provedor)
  let parsed: Record<string, unknown> = {};
  try {
    parsed = extractJsonObject(rawText) ?? {};
  } catch {
    /* resposta inválida, tratada abaixo */
  }
  const cleanHtml = typeof parsed.html === "string" ? sanitizeCustomHtmlBlock(parsed.html, { prefix }) : "";
  if (!cleanHtml) {
    return NextResponse.json({ error: "A IA devolveu uma resposta inválida. Tente de novo." }, { status: 502 });
  }

  const summary =
    typeof parsed.summary === "string" && parsed.summary.trim()
      ? parsed.summary.trim().slice(0, 180)
      : "Conteúdo HTML atualizado com identidade da loja.";
  const suggestedTitle =
    typeof parsed.suggestedTitle === "string" && parsed.suggestedTitle.trim()
      ? parsed.suggestedTitle.trim().slice(0, 60)
      : body.sectionTitle || "Bloco HTML";

  return NextResponse.json({ html: cleanHtml, summary, suggestedTitle });
}
