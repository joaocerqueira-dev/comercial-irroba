/**
 * Conferência da home (passo 5 da skill-lime, notas/revisao.md): a home ao lado das propostas
 * anteriores e das referências, o teste do logo trocado bloco a bloco, os textos lidos sem o
 * logo e o bloco mais fraco. A IA aponta ids; o que não existe é recusado aqui.
 * Fica fora do blueprint: editor, link do cliente e export não mudam.
 */
import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { compileStorefrontDocument } from "@/lib/irroba-blocks/compiler";
import { getNormalizedSectionLayout, sanitizeBlueprintImageUrls, StoreBlueprintSchema, type StoreBlueprint } from "@/lib/types/blueprint";
import { enabledSectionIds, homeSectionsFromPlan } from "./home";
import { planDate } from "./history";
import { has, type CheckResult } from "./plan-check";
import { REVIEW_HOME_IDS, type Plan, type Review } from "./schemas";
import type { WorkflowData } from "./stages";

export type ReviewHomeId = (typeof REVIEW_HOME_IDS)[number];

/** Sha do documento compilado: muda com qualquer ajuste no editor (ordem, texto, cor). */
const hashes = new WeakMap<StoreBlueprint, string>();
export function homeDocumentHash(bp: StoreBlueprint): string {
  let h = hashes.get(bp);
  if (!h) {
    h = createHash("sha256").update(compileStorefrontDocument(bp)).digest("hex").slice(0, 32);
    hashes.set(bp, h);
  }
  return h;
}

// ---------------------------------------------------------------------------
// Propostas anteriores (de todos os usuários, como a trava anti-repetição)
// ---------------------------------------------------------------------------

export interface RecentHome {
  /** Rótulo anônimo: H1 é a mais recente. */
  id: ReviewHomeId;
  /** Data do plano (ISO). */
  data: string;
  /** Já anônimo: sem nome, logo nem rodapé da outra loja. */
  blueprint: StoreBlueprint;
}

type ReviewDb = Pick<PrismaClient, "proposalWorkflow" | "storePreview">;

function parseBlueprint(raw: unknown): StoreBlueprint | null {
  const strict = StoreBlueprintSchema.safeParse(raw);
  if (strict.success) return strict.data;
  const lenient = StoreBlueprintSchema.safeParse(sanitizeBlueprintImageUrls(raw));
  return lenient.success ? lenient.data : null;
}

/** A home de outra loja para a folha de comparação: o nome vira o rótulo e o logo sai. */
export function anonymousBlueprint(bp: StoreBlueprint, id: ReviewHomeId): StoreBlueprint {
  return { ...bp, brand: { ...bp.brand, name: `Proposta ${id}`, logoUrl: "" } };
}

/**
 * As `n` propostas mais recentes (pela data do plano) cuja home foi montada pelo plano
 * (`proposalPlanHash`), de qualquer usuário. Nada do lojista sai daqui além do blueprint anônimo.
 */
export async function recentHomes(db: ReviewDb, previewId: string, n = 3): Promise<RecentHome[]> {
  const rows = await db.proposalWorkflow.findMany({
    where: { previewId: { not: previewId } },
    select: { previewId: true, plan: true, updatedAt: true },
  });
  const dated = rows
    .filter((r) => r.previewId !== previewId && r.plan != null)
    .map((r) => {
      const geradoEm = (r.plan as { geradoEm?: unknown }).geradoEm;
      return { previewId: r.previewId, date: planDate(typeof geradoEm === "string" ? geradoEm : undefined, r.updatedAt) };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    // Algumas não chegaram a montar a home: olha um pouco além das n
    .slice(0, Math.max(n, 1) * 4);
  if (!dated.length) return [];
  const previews = await db.storePreview.findMany({ where: { id: { in: dated.map((d) => d.previewId) } }, select: { id: true, blueprint: true } });
  const byId = new Map(previews.map((p) => [p.id, p.blueprint]));
  const out: RecentHome[] = [];
  for (const d of dated) {
    if (out.length >= Math.min(n, REVIEW_HOME_IDS.length)) break;
    const bp = parseBlueprint(byId.get(d.previewId));
    if (!bp?.proposalPlanHash) continue;
    const id = REVIEW_HOME_IDS[out.length];
    out.push({ id, data: d.date.toISOString(), blueprint: anonymousBlueprint(bp, id) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Ids e resposta da IA
// ---------------------------------------------------------------------------

export interface ReviewIds {
  /** Seções ligadas da home, na ordem. */
  secoes: string[];
  /** H* com captura. */
  anteriores: string[];
  /** R* com captura. */
  referencias: string[];
}

export function reviewIds(bp: StoreBlueprint, capturas: Review["capturas"]): ReviewIds {
  return {
    secoes: enabledSectionIds(bp),
    anteriores: capturas.anteriores.filter((a) => a.captura).map((a) => a.id),
    referencias: capturas.referencias.filter((r) => r.captura).map((r) => r.id),
  };
}

/** Seções do plano que estão ligadas na home: cada uma precisa do teste do logo trocado. */
export function planSectionsInHome(plan: Plan | null | undefined, bp: StoreBlueprint | null | undefined): string[] {
  if (!plan || !bp) return [];
  const on = new Set(enabledSectionIds(bp));
  return homeSectionsFromPlan(plan).map((s) => s.id).filter((id) => on.has(id));
}

const str = (max: number) => z.string().catch("").transform((s) => s.replace(/\s+/g, " ").trim().slice(0, max));
const yes = z
  .union([z.boolean(), z.string()])
  .catch(false)
  .transform((v) => v === true || (typeof v === "string" && /^(sim|true|passa)$/i.test(v.trim())));
const TestDraft = z.object({ secao: str(120), passa: yes, porque: str(500) });
const list = <T extends z.ZodTypeAny>(item: T) => z.array(z.unknown()).catch([]).transform((a) => a.flatMap((x) => {
  const r = item.safeParse(x);
  return r.success ? [r.data as z.output<T>] : [];
}));

const ReviewDraftSchema = z.object({
  pareceCom: list(z.object({ id: str(10), em: str(500) })),
  referencias: list(z.object({ id: str(10), reconhece: str(500) })),
  logoTrocado: list(TestDraft),
  textosSemLogo: list(TestDraft),
  maisFraco: z.object({ secao: str(120), porque: str(500), sugestao: str(500) }).optional().catch(undefined),
});

export type ReviewDraft = Pick<Review, "pareceCom" | "referencias" | "logoTrocado" | "textosSemLogo" | "maisFraco">;

export interface ParsedReview {
  review: ReviewDraft;
  /** Ids que a IA citou e não existem. */
  recusados: string[];
}

/** Resposta da IA em conferência: id inexistente cai e é listado; seção repetida vale a primeira. */
export function parseReview(raw: unknown, ids: ReviewIds): ParsedReview {
  const d = ReviewDraftSchema.safeParse(raw && typeof raw === "object" ? raw : {});
  const draft = d.success ? d.data : ReviewDraftSchema.parse({});
  const recusados: string[] = [];
  const keep = (id: string, allowed: ReadonlyArray<string>) => {
    const ok = allowed.includes(id);
    if (!ok && id) recusados.push(id);
    return ok;
  };
  const tests = (items: typeof draft.logoTrocado) => {
    const seen = new Set<string>();
    return items.filter((t) => {
      if (!keep(t.secao, ids.secoes) || seen.has(t.secao)) return false;
      seen.add(t.secao);
      return true;
    });
  };
  const pareceCom = draft.pareceCom
    .filter((p) => keep(p.id, ids.anteriores) && p.em)
    .map((p) => ({ id: p.id as ReviewHomeId, em: p.em }));
  const referencias = draft.referencias.filter((r) => keep(r.id, ids.referencias));
  const maisFraco = draft.maisFraco && keep(draft.maisFraco.secao, ids.secoes) ? draft.maisFraco : undefined;
  return {
    review: { pareceCom, referencias, logoTrocado: tests(draft.logoTrocado), textosSemLogo: tests(draft.textosSemLogo), maisFraco },
    recusados,
  };
}

// ---------------------------------------------------------------------------
// O que a IA lê de cada seção
// ---------------------------------------------------------------------------

export interface ReviewSection {
  id: string;
  rotulo: string;
  titulo?: string;
  mecanismo?: string;
  forma?: string;
  /** Textos visíveis da seção (do lojista: dado não confiável). */
  texto: string;
}

const TEXT_KEYS = new Set(["title", "headline", "subheadline", "ctaText", "subtitle", "text", "html"]);

function textsOf(value: unknown, out: string[], depth = 0): void {
  if (depth > 4 || value == null) return;
  if (Array.isArray(value)) value.forEach((v) => textsOf(v, out, depth + 1));
  else if (typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === "string" && TEXT_KEYS.has(k)) out.push(k === "html" ? v.replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ") : v);
      else if (typeof v === "object") textsOf(v, out, depth + 1);
    }
  }
}

/** Seções ligadas da home, com o que o plano diz delas e os textos que aparecem. */
export function reviewSections(bp: StoreBlueprint, plan: Plan | null): ReviewSection[] {
  const fromPlan = new Map((plan ? homeSectionsFromPlan(plan) : []).map((s) => [s.id, s]));
  const blocks = new Map((plan?.blocos ?? []).map((b, i) => [b.id || `b${i + 1}`, b]));
  const custom = new Map((bp.sections.customSections ?? []).map((c) => [c.id, c]));
  return getNormalizedSectionLayout(bp.sections.layout, bp.sections.customSections)
    .filter((s) => s.enabled)
    .map((s) => {
      const planned = fromPlan.get(s.id);
      const block = planned ? blocks.get(planned.blockId) : undefined;
      const texts: string[] = [];
      const c = custom.get(s.id);
      if (c) textsOf(c, texts);
      else if (s.id === "hero") textsOf((bp.sections.heroSlides ?? []).filter((h) => h.enabled !== false), texts);
      else textsOf((bp.sections as Record<string, unknown>)[s.id], texts);
      return {
        id: s.id,
        rotulo: planned?.recurso ?? s.label,
        titulo: block?.titulo,
        mecanismo: block?.mecanismo,
        forma: block?.forma,
        texto: texts.join(" · ").replace(/\s+/g, " ").trim().slice(0, 700),
      };
    });
}

// ---------------------------------------------------------------------------
// Trava
// ---------------------------------------------------------------------------

/** Trava da conferência: atual (mesmo carimbo da home), teste do logo em toda seção do plano, semelhança contestada e confirmada. */
export function checkReviewStage(data: Pick<WorkflowData, "review" | "blueprint" | "plan">): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  const { review, blueprint, plan } = data;
  if (!review) {
    out.erros.push("Faça a conferência da home");
    return out;
  }
  if (!blueprint?.proposalPlanHash || review.homeStamp !== blueprint.proposalPlanHash) {
    out.erros.push("a home foi montada de novo depois da conferência; confira de novo");
  } else if (review.homeHash !== homeDocumentHash(blueprint)) {
    out.avisos.push("a home foi ajustada no editor depois da conferência; confira de novo se a mudança mexeu no visual");
  }
  const tested = new Set(review.logoTrocado.map((t) => t.secao));
  const missing = planSectionsInHome(plan, blueprint).filter((id) => !tested.has(id));
  if (missing.length) out.erros.push(`seção sem o teste do logo trocado: ${missing.join(", ")}`);
  const failing = review.logoTrocado.filter((t) => !t.passa).map((t) => t.secao);
  if (failing.length) out.avisos.push(`não passa no teste do logo trocado: ${failing.join(", ")}`);
  if (review.pareceCom.length && !has(review.contestacao)) {
    out.erros.push(`a home parece com proposta anterior (${review.pareceCom.map((p) => p.id).join(", ")}): refaça ou conteste por escrito`);
  }
  if (!review.confirmadaEm) out.erros.push("Confirme a conferência depois de olhar as folhas");
  if (!review.visual) out.avisos.push("a conferência foi feita sem imagem: a IA leu só a estrutura da home");
  return out;
}
