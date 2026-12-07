import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractJsonObject } from "@/lib/ai/architect";
import { describeAiError } from "@/lib/ai/errors";
import { getUserTextAi } from "@/lib/ai/providers";
import { hidesContentWithoutScript, sanitizeRichHtmlBlock } from "@/lib/irroba-blocks/rich-html";
import { sanitizeCustomHtmlBlock } from "@/lib/irroba-blocks/sanitize";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { getPreviewWithBlueprint } from "@/lib/previews/repository";
import type { StoreBlueprint } from "@/lib/types/blueprint";

export const runtime = "nodejs";
export const maxDuration = 60;

const BodySchema = z.object({
  prompt: z.string().trim().min(3, "Descreva o que deseja gerar (mínimo 3 caracteres).").max(2000),
  currentHtml: z.string().max(150000).optional(),
  sectionTitle: z.string().max(120).optional(),
  widthMode: z.enum(["container", "full"]).optional().default("container"),
  mode: z.enum(["generate", "refine"]).optional().default("generate"),
  // Seção de Conteúdo HTML: aceita <style>/<script> inline (animações). Blocos editoriais: só CSS inline.
  rich: z.boolean().optional().default(false),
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

const STRICT_RULES = [
  `1. Utilize APENAS estilos inline (style="...") e tags HTML semânticas (<section>, <div>, <h2>, <h3>, <p>, <a>, <img>, <ul>, <li>, <details>, <summary>, <table>, <span>).`,
  `2. PROIBIDO usar <style>, <script>, <iframe>, <form>, <input>, classes externas não-inline ou atributos onclick/onerror/onload.`,
  `3. Layout 100% responsivo sem media queries: use display:flex; flex-wrap:wrap; gap:...; flex:1 1 260px; box-sizing:border-box; max-width:100%.`,
  `4. Garanta alto contraste entre texto e fundo e espaçamento equilibrado.`,
  `5. Se usar links (<a href="#">), estilize como botões acessíveis em português.`,
];

const RICH_RULES = [
  `1. Esta seção ACEITA CSS e JavaScript: entregue o HTML semântico com UM bloco <style> e, quando houver efeito disparado por rolagem/clique/contador, UM bloco <script> inline. Os seletores do <style> são relativos à seção (serão escopados automaticamente).`,
  `2. Quando o pedido mencionar efeitos, animações, movimento, hover, brilho, contador ou "aparecer ao rolar", implemente-os de verdade no <style>/<script> — nunca só descreva.`,
  `3. opacity, transform, transition e animation ficam SOMENTE no <style> (em classes), nunca no atributo style="" do elemento animado: o estilo inline vence a folha de estilo e trava o efeito (ex.: :hover não funciona).`,
  `4. Se o <style> esconder algo até ser revelado (opacity:0, visibility:hidden, transform fora do lugar), o <script> que adiciona a classe de revelação é OBRIGATÓRIO e deve revelar tudo de imediato se IntersectionObserver não existir. Sem <script>, não esconda nada.`,
  `5. No <script>, use apenas a variável root (o elemento da seção, já definida — não a redeclare) — nunca document.querySelector global. Prefira IntersectionObserver, @keyframes e transition.`,
  `6. Obrigatório incluir @media (prefers-reduced-motion: reduce) desligando animações e deixando todo o conteúdo visível.`,
  `7. Ícones: use <svg> inline. PROIBIDO <img> com src data: (é removido e a imagem fica vazia).`,
  `8. PROIBIDO: <script src>, bibliotecas externas/CDN, <iframe>, <form>, <input>, position:fixed e @import.`,
  `9. Layout 100% responsivo: display:flex; flex-wrap:wrap; gap; box-sizing:border-box; max-width:100%; use @media no <style> quando precisar.`,
  `10. Garanta alto contraste entre texto e fundo e espaçamento equilibrado.`,
  `11. Se usar links (<a href="#">), estilize como botões acessíveis em português.`,
];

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

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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
  // Seção rica leva <style>/<script>: cortar no meio faz a IA reescrever sem o final do código.
  // ponytail: teto fixo de 60k no prompt; seção maior que isso ainda é cortada (avisar o usuário se virar problema)
  const snippetLimit = body.rich ? 60000 : 12000;
  const currentHtmlSnippet = body.currentHtml?.trim() ? body.currentHtml.trim().slice(0, snippetLimit) : "";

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
      : `- Não invente URLs de imagem externas quebradas; use layouts tipográficos, cards ou badges${body.rich ? "" : " com CSS inline"} caso não use uma das URLs fornecidas.`,
    ``,
    body.rich
      ? `Regras Obrigatórias (Conteúdo HTML com CSS e animações):`
      : `Regras Obrigatórias de Compatibilidade SunEditor & Segurança:`,
    ...(body.rich ? RICH_RULES : STRICT_RULES),
    ``,
    currentHtmlSnippet ? `HTML atual para refinar:\n\`\`\`html\n${currentHtmlSnippet}\n\`\`\`\n` : "",
    `Pedido do usuário:\n"${body.prompt}"`,
    ``,
    `Retorne APENAS um JSON válido com esta estrutura exata:`,
    `{`,
    body.rich
      ? `  "html": "<style>...</style><section class=\\"...\\">...</section><script>...</script>",`
      : `  "html": "<div style=\\"...\\">...</div>",`,
    `  "summary": "Resumo curto em português do que foi criado ou alterado (até 140 chars)",`,
    `  "suggestedTitle": "Título curto para a seção (até 45 chars)"`,
    `}`,
  ]
    .filter(Boolean)
    .join("\n");

  const startedAt = Date.now();
  const askAi = async (prompt: string) => {
    const response = await generateText({
      model: textAi.model,
      prompt,
      abortSignal: AbortSignal.any([req.signal, AbortSignal.timeout(28_000)]),
    });
    let parsed: Record<string, unknown> = {};
    // Falha de parse/sanitização não passa pelo describeAiError (o texto da IA não é erro do provedor)
    try {
      parsed = extractJsonObject(response.text.trim()) ?? {};
    } catch {
      /* resposta inválida, tratada abaixo */
    }
    const html =
      typeof parsed.html !== "string"
        ? ""
        : body.rich
          ? sanitizeRichHtmlBlock(parsed.html)
          : sanitizeCustomHtmlBlock(parsed.html);
    return { parsed, html };
  };

  let parsed: Record<string, unknown>;
  let cleanHtml: string;
  try {
    ({ parsed, html: cleanHtml } = await askAi(systemPrompt));
    // CSS que esconde o conteúdo sem o <script> que o revela deixa a seção em branco: uma nova
    // tentativa, se ainda couber no maxDuration (2 × 28s)
    if (body.rich && hidesContentWithoutScript(cleanHtml) && Date.now() - startedAt < 25_000) {
      const retry = await askAi(
        `${systemPrompt}\n\nATENÇÃO: a resposta anterior escondia elementos no <style> (opacity:0/visibility:hidden) sem o <script> que os revela, e a seção ficou em branco. Inclua o <script> obrigatório ou não esconda nada.`
      );
      if (retry.html && !hidesContentWithoutScript(retry.html)) ({ parsed, html: cleanHtml } = retry);
    }
  } catch (err) {
    // Só a mensagem fixa vai ao log e ao cliente: o erro cru pode ecoar a chave
    const error = describeAiError(err);
    console.error(`[ai-html] Falha ao gerar HTML (${textAi.provider}): ${error}`);
    return NextResponse.json({ error }, { status: 502 });
  }
  if (!cleanHtml) {
    return NextResponse.json(
      { error: "A IA devolveu uma resposta inválida. Tente de novo." },
      { status: 502 }
    );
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
