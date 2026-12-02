/**
 * Entrega (passos 6, 7 e 9 da skill-lime): o resumo final, montado só do que está gravado
 * (sem IA), as vagas de imagem nova e a trava da entrega. Fica fora do blueprint.
 */
import { getNormalizedSectionLayout, type ExtractedStoreData, type StoreBlueprint } from "@/lib/types/blueprint";
import { normalizeHex } from "@/lib/ai/color-utils";
import { checkHomeStage, homeSectionsFromPlan, type HomeSectionKind } from "./home";
import { has, type CheckResult } from "./plan-check";
import { homeDocumentHash } from "./review";
import type { ImagePrompt, Plan, Summary } from "./schemas";
import type { WorkflowData } from "./stages";
import type { TasteLeakContext } from "./taste";

export { formatImagePrompts, formatSummaryMarkdown, markdownFileName } from "./summary-format";

/** O que o resumo lê do workflow. */
export type SummaryInput = Pick<WorkflowData, "plan" | "identity" | "briefing" | "review" | "blueprint" | "openings">;

/** Parte fixa do "não verificado" (entrega.md, item 6). */
export const ALWAYS_UNVERIFIED = [
  "Nada foi testado dentro do painel Lime.",
  "Widgets de terceiros (avaliações, chat, Instagram) dependem da configuração real da loja.",
  "Links e categorias precisam existir no cadastro da loja.",
] as const;

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const htmlText = (html: string) => html.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ");

const THEME_ROLES: ReadonlyArray<[keyof NonNullable<Plan["tema"]>, string]> = [
  ["fundo", "Fundo"],
  ["texto", "Texto"],
  ["primaria", "Primária"],
  ["secundaria", "Secundária"],
  ["botao", "Botão"],
];

/** Cores medidas na loja, com o mesmo C* que o plano usa. */
function measured(identity: SummaryInput["identity"]): Map<string, string> {
  const out = new Map<string, string>();
  if (!identity) return out;
  const { fundos, textos, botoes, artes } = identity.paleta;
  for (const raw of [...fundos, ...textos, ...botoes, ...artes.map((a) => a.hex)]) {
    const hex = normalizeHex(raw, "").toUpperCase();
    if (hex && !out.has(hex)) out.set(hex, `C${out.size + 1}`);
  }
  return out;
}

/** Paleta da proposta: os hex do tema do plano (medidos na loja). Sem tema, a do blueprint. */
export function summaryPalette(input: SummaryInput): Summary["paleta"] {
  const ids = measured(input.identity);
  const tema = input.plan?.tema;
  const seen = new Set<string>();
  const out: Summary["paleta"] = [];
  const add = (raw: string | undefined, papel: string) => {
    const hex = normalizeHex(raw ?? "", "").toUpperCase();
    if (!hex || seen.has(`${papel}:${hex}`)) return;
    seen.add(`${papel}:${hex}`);
    out.push({ id: ids.get(hex), hex, papel });
  };
  for (const [key, papel] of THEME_ROLES) add(tema?.[key], papel);
  if (!out.length && input.blueprint) {
    const t = input.blueprint.theme;
    add(t.bodyBackground, "Fundo");
    add(t.bodyForeground, "Texto");
    add(t.primaryBackground, "Primária");
    add(t.btnPrimaryBackground, "Botão");
  }
  return out;
}

/** Hex da paleta para o prompt de imagem: a mesma cor em dois papéis (fundo e botão) vai uma vez só. */
export function promptPalette(input: SummaryInput): string[] {
  return [...new Set(summaryPalette(input).map((c) => c.hex))];
}

/** Categorias do menu da proposta e links internos dos blocos HTML que a extração não tem. Sem extração, nada é afirmado. */
function missingCategories(bp: StoreBlueprint, extracted: ExtractedStoreData | null): string[] {
  if (!extracted) return [];
  const known = new Set<string>();
  for (const c of extracted.categories ?? []) {
    known.add(fold(c.label));
    known.add(fold(c.href.replace(/^https?:\/\/[^/]+/i, "")));
  }
  const used: string[] = bp.sections.categories.map((c) => c.label);
  for (const c of bp.sections.customSections ?? []) {
    if (c.kind !== "html") continue;
    for (const m of c.html.matchAll(/<a\b[^>]*href="(\/[^"#?]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
      if (known.has(fold(m[1]))) continue;
      used.push(htmlText(m[2]).replace(/\s+/g, " ").trim() || m[1]);
    }
  }
  const out: string[] = [];
  for (const label of used) {
    const f = fold(label);
    if (f && !known.has(f) && !out.some((o) => fold(o) === f)) out.push(label.trim().slice(0, 80));
  }
  return out;
}

const PRICE = /R\$\s?\d/;

/** Resumo da entrega a partir do que está gravado. Puro: quem chama grava. */
export function buildSummary(wf: SummaryInput, extracted: ExtractedStoreData | null, now = new Date()): Summary {
  const bp = wf.blueprint;
  if (!bp?.proposalPlanHash) throw new Error("home sem carimbo");
  const fromPlan = new Map((wf.plan ? homeSectionsFromPlan(wf.plan) : []).map((s) => [s.id, s]));
  const custom = new Map((bp.sections.customSections ?? []).map((c) => [c.id, c]));
  const estrutura = getNormalizedSectionLayout(bp.sections.layout, bp.sections.customSections)
    .filter((s) => s.enabled)
    .map((s) => {
      const planned = fromPlan.get(s.id);
      const c = custom.get(s.id);
      return { secao: s.id, recurso: planned?.recurso ?? s.irrobaModule ?? s.label, titulo: planned?.titulo || c?.title || s.label };
    });

  const tema = wf.plan?.tema;
  const fonte = { titulo: tema?.fonteTitulo || bp.theme.headingFont, texto: tema?.fonteTexto || bp.theme.bodyFont, motivo: tema?.motivoFonte };
  const menuOrder = wf.identity?.menu.length ? wf.identity.menu : bp.sections.categories.map((c) => c.label);
  const promessas = (wf.identity?.promessas ?? []).flatMap((p) =>
    p.situacao === "conferida" ? [] : [{ tipo: p.tipo, situacao: p.situacao, decisao: has(p.decisao) ? p.decisao!.trim() : undefined }],
  );

  const naoVerificado: string[] = [...ALWAYS_UNVERIFIED];
  if (!extracted) naoVerificado.push("Categorias não conferidas (extração da loja indisponível): confira no cadastro se as do menu e dos blocos existem.");
  const htmlBlocks = (bp.sections.customSections ?? []).flatMap((c) => (c.kind === "html" ? [htmlText(c.html)] : []));
  if (htmlBlocks.some((t) => PRICE.test(t))) naoVerificado.push("Preços escritos nos blocos de Conteúdo HTML são ilustrativos: confira com a loja.");
  if (wf.briefing?.imagens === "novas") naoVerificado.push("As artes novas ainda não existem: a home usa fotos provisórias até as imagens dos prompts serem geradas.");
  if (wf.review && !wf.review.visual) naoVerificado.push("A conferência foi feita sem imagem: a IA leu só a estrutura da home.");
  if (wf.review?.pareceCom.length && has(wf.review.contestacao)) {
    const em = wf.review.pareceCom.map((p) => `${p.id}: ${p.em}`).join("; ");
    naoVerificado.push(`A conferência apontou semelhança com proposta anterior (${em}) e foi contestada: "${wf.review.contestacao!.trim()}"`);
  }
  for (const aviso of checkHomeStage(wf).avisos) naoVerificado.push(`Aviso de entrega pendente: ${aviso}`);

  return {
    homeStamp: bp.proposalPlanHash,
    homeHash: homeDocumentHash(bp),
    geradoEm: now.toISOString(),
    estrutura,
    paleta: summaryPalette(wf),
    fonte,
    menu: { ordem: [...menuOrder], criar: missingCategories(bp, extracted) },
    promessas,
    naoVerificado,
    vereditos: [],
  };
}

// ---------------------------------------------------------------------------
// Vagas de imagem nova (prompts-imagem.md)
// ---------------------------------------------------------------------------

export const IMAGE_SIZES = {
  abertura: { orientacao: "horizontal", proporcao: "3:2", largura: 1800, altura: 1200 },
  banner: { orientacao: "horizontal", proporcao: "2:1", largura: 1600, altura: 800 },
  quadrado: { orientacao: "quadrada", proporcao: "1:1", largura: 1400, altura: 1400 },
} as const satisfies Record<string, Pick<ImagePrompt, "orientacao" | "proporcao" | "largura" | "altura">>;

export interface ImageSlot {
  /** Id da seção na home. */
  id: string;
  kind: HomeSectionKind;
  bloco: string;
  /** Nome curto do arquivo, sem número nem extensão. */
  nome: string;
  tamanho: (typeof IMAGE_SIZES)[keyof typeof IMAGE_SIZES];
}

/** Seções ligadas da home que recebem imagem (abertura, banners e blocos HTML), na ordem da página. */
export function imageSlots(plan: Plan | null, bp: StoreBlueprint | null | undefined): ImageSlot[] {
  if (!plan || !bp) return [];
  const planned = new Map(homeSectionsFromPlan(plan).map((s) => [s.id, s]));
  return getNormalizedSectionLayout(bp.sections.layout, bp.sections.customSections)
    .filter((s) => s.enabled)
    .flatMap((s) => {
      const p = planned.get(s.id);
      if (!p || !["hero", "html", "banner"].includes(p.kind)) return [];
      const tamanho = p.abertura ? IMAGE_SIZES.abertura : p.kind === "banner" ? IMAGE_SIZES.banner : IMAGE_SIZES.quadrado;
      const nome = (p.abertura ? "abertura" : p.blockId).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "bloco";
      return [{ id: s.id, kind: p.kind, bloco: (p.titulo || p.mecanismo || p.recurso).slice(0, 80), nome, tamanho }];
    });
}

// ---------------------------------------------------------------------------
// Gosto e trava
// ---------------------------------------------------------------------------

/** O que o veredito não pode citar, tirado desta proposta. */
export function tasteContext(
  wf: Pick<WorkflowData, "identity" | "voice"> & { storeName: string; slug: string; sourceUrl?: string },
  extracted: ExtractedStoreData | null,
): TasteLeakContext {
  const contacts: Partial<ExtractedStoreData["contacts"]> = extracted?.contacts ?? {};
  return {
    storeName: wf.storeName || extracted?.storeName,
    slug: wf.slug,
    sourceUrl: wf.sourceUrl || extracted?.sourceUrl,
    produtos: (extracted?.products ?? []).map((p) => p.title),
    redes: [...(wf.identity?.redes ?? []), contacts.instagram, contacts.facebook].filter((r): r is string => Boolean(r)),
    voz: [...(wf.voice?.frases ?? []), ...(wf.identity?.frasesCandidatas ?? [])].flatMap((f) => (f.frase ? [f.frase] : [])),
    contatos: [contacts.whatsapp, contacts.phone, contacts.email].filter((c): c is string => Boolean(c)),
    endereco: contacts.address,
  };
}

/** Trava da entrega: resumo da home atual e ao menos um veredito de gosto. */
export function checkDeliveryStage(data: Pick<WorkflowData, "summary" | "blueprint" | "briefing">): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  const { summary, blueprint } = data;
  if (!summary) {
    out.erros.push("Gere o resumo da entrega");
    return out;
  }
  if (!blueprint?.proposalPlanHash || summary.homeStamp !== blueprint.proposalPlanHash) {
    out.erros.push("a home foi montada de novo depois do resumo; gere o resumo de novo");
  } else if (summary.homeHash && summary.homeHash !== homeDocumentHash(blueprint)) {
    out.avisos.push("a home foi ajustada no editor depois do resumo; gere de novo se a mudança mexeu na estrutura");
  }
  if (data.briefing?.imagens === "novas" && !summary.promptsImagem?.imagens.length) {
    out.avisos.push("As artes são novas e os prompts de imagem não foram gerados: gere o resumo de novo");
  }
  if (!summary.vereditos.length) out.erros.push("Registre ao menos um veredito de gosto (o que foi aprovado ou reprovado, com o motivo)");
  return out;
}
