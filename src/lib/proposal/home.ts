/**
 * Home da proposta (passo 4.2 da skill-lime): o plano vira o blueprint do preview.
 * Montar a home substitui a página inicial: marca, logo, produtos, categorias e rodapé vêm
 * da base; a ordem das seções, o tema e os blocos vêm do plano e da abertura escolhida.
 * Só funções puras: a IA (home-writer) e a gravação ficam na rota.
 */
import { createHash } from "node:crypto";
import { compileStorefrontDocument } from "@/lib/irroba-blocks/compiler";
import { sanitizeCustomHtmlBlock, validateCustomHtmlBlock } from "@/lib/irroba-blocks/sanitize";
import {
  CUSTOM_SECTION_MODULE_LABELS,
  DEFAULT_SECTION_LAYOUT,
  getNormalizedSectionLayout,
  isValidBlueprintImageUrl,
  StoreBlueprintSchema,
  type CustomSection,
  type SectionConfig,
  type StoreBlueprint,
} from "@/lib/types/blueprint";
import { checkDelivery } from "./delivery-check";
import { keepStoreImages, MAX_OPENING_HTML, withPlanTheme } from "./openings";
import { has, type CheckResult } from "./plan-check";
import { planHash } from "./plan-draft";
import type { Identity, Openings, Plan, PlanBlock, StorePromise } from "./schemas";
import type { WorkflowData } from "./stages";

/** Recurso do Lime de cada seção, como a tela mostra. */
export const HOME_RESOURCES = {
  heroBanner: "Banner v2 (abertura)",
  htmlFull: "Conteúdo HTML 100%",
  htmlContainer: "Conteúdo HTML 1280px",
  lista: "Lista de produtos",
  banner: "Banner v2",
  beneficios: "Banner Tarja",
  newsletter: "Newsletter",
} as const;

export type HomeSectionKind = "hero" | "html" | "showcase" | "banner" | "tarja" | "newsletter";

/** Uma seção da home, na ordem do plano. */
export interface HomeSection {
  /** Id no layout do blueprint: "hero", "newsletter" ou `proposta-<bloco>`. */
  id: string;
  blockId: string;
  kind: HomeSectionKind;
  /** É o primeiro bloco do plano (a abertura escolhida). */
  abertura: boolean;
  recurso: string;
  titulo?: string;
  mecanismo?: string;
}

/** O que a IA da home escolheu para cada bloco (por id do bloco do plano). */
export interface HomeBlockContent {
  productIds?: string[];
  /** P* da identidade. */
  foto?: string;
  cta?: string;
  /** Já preparado com `prepareHomeHtml`. */
  html?: string;
}
export type HomeContents = Record<string, HomeBlockContent>;

const sectionId = (b: PlanBlock, i: number) => `proposta-${b.id || `b${i + 1}`}`.slice(0, 120);

/** A correspondência bloco do plano → seção do blueprint, na ordem do plano. */
export function homeSectionsFromPlan(plan: Plan): HomeSection[] {
  const out: HomeSection[] = [];
  let newsletter = false;
  plan.blocos.forEach((b, i) => {
    const base = { blockId: b.id || `b${i + 1}`, titulo: b.titulo, mecanismo: b.mecanismo };
    const first = i === 0;
    switch (b.tipo) {
      case "html":
        out.push({ ...base, id: sectionId(b, i), kind: "html", abertura: first, recurso: first ? HOME_RESOURCES.htmlFull : HOME_RESOURCES.htmlContainer });
        break;
      case "banner":
        if (first) out.push({ ...base, id: "hero", kind: "hero", abertura: true, recurso: HOME_RESOURCES.heroBanner });
        else out.push({ ...base, id: sectionId(b, i), kind: "banner", abertura: false, recurso: HOME_RESOURCES.banner });
        break;
      case "lista":
        out.push({ ...base, id: sectionId(b, i), kind: "showcase", abertura: false, recurso: HOME_RESOURCES.lista });
        break;
      case "beneficios":
        out.push({ ...base, id: sectionId(b, i), kind: "tarja", abertura: false, recurso: HOME_RESOURCES.beneficios });
        break;
      case "newsletter":
        // A newsletter nativa é uma só
        if (!newsletter) out.push({ ...base, id: "newsletter", kind: "newsletter", abertura: false, recurso: HOME_RESOURCES.newsletter });
        newsletter = true;
        break;
    }
  });
  return out;
}

/** Tokens do Lime a partir do tema do blueprint (formato de `checkDelivery`). */
export function limeThemeTokens(theme: StoreBlueprint["theme"]): Record<string, string> {
  return {
    "body-background": theme.bodyBackground,
    "body-foreground": theme.bodyForeground,
    "primary-background": theme.primaryBackground,
    "primary-foreground": theme.primaryForeground,
    "secondary-background": theme.secondaryBackground,
    "secondary-foreground": theme.secondaryForeground,
    "neutral-background": theme.neutralBackground,
    "neutral-foreground": theme.neutralForeground,
    "btn-primary-background": theme.btnPrimaryBackground,
    "btn-primary-color": theme.btnPrimaryColor,
    "btn-secondary-background": theme.btnSecondaryBackground,
    "btn-secondary-color": theme.btnSecondaryColor,
  };
}

const PROMISE_LABELS: Record<StorePromise["tipo"], { titulo: string; icon: string }> = {
  frete: { titulo: "Frete", icon: "truck" },
  parcelas: { titulo: "Parcelamento", icon: "credit-card" },
  pix: { titulo: "Pix", icon: "credit-card" },
  cupom: { titulo: "Cupom", icon: "shield-check" },
};

/** Só promessas conferidas em mais de uma página ou com a decisão do usuário. */
export function promiseItems(identity: Identity | null): Array<{ icon: string; title: string; subtitle: string }> {
  return (identity?.promessas ?? []).flatMap((p) => {
    const texto = has(p.decisao) ? p.decisao! : p.situacao === "conferida" ? p.ocorrencias[0]?.valor : undefined;
    if (!texto || !has(texto)) return [];
    const label = PROMISE_LABELS[p.tipo];
    return [{ icon: label.icon, title: label.titulo, subtitle: texto.trim().slice(0, 200) }];
  });
}

/** Foto P* da identidade, com endereço aceito no blueprint. */
export function photoById(identity: Identity | null, id: string | undefined): string | undefined {
  const m = /^P(\d+)$/i.exec((id ?? "").replace(/\s+/g, ""));
  const url = m ? identity?.fotos[Number(m[1]) - 1]?.url : undefined;
  return url && /^https?:\/\//i.test(url) && isValidBlueprintImageUrl(url) ? url : undefined;
}

/** Primeira foto A da identidade com endereço aceito no blueprint (o P* e o endereço). */
export function firstGoodPhoto(identity: Identity | null): { id: string; url: string } | undefined {
  const fotos = identity?.fotos ?? [];
  for (const classe of ["A", undefined] as const) {
    for (let i = 0; i < fotos.length; i++) {
      if (classe && fotos[i].classe !== classe) continue;
      const url = photoById(identity, `P${i + 1}`);
      if (url) return { id: `P${i + 1}`, url };
    }
  }
  return undefined;
}

/** Bloco HTML escrito pela IA: só imagens da loja, `<style>` preso ao prefixo, nada de script. */
export function prepareHomeHtml(raw: string, opts: { prefix: string; images: ReadonlySet<string> }): { html: string; problemas: string[] } {
  const cut = raw.slice(0, MAX_OPENING_HTML);
  if (!cut.trim()) return { html: "", problemas: ["a resposta veio sem HTML"] };
  const { html: kept, removidas } = keepStoreImages(cut, opts.images);
  const problemas = validateCustomHtmlBlock(kept, { prefix: opts.prefix });
  if (removidas) problemas.push(`${removidas} imagem(ns) de fora da loja removida(s)`);
  const html = sanitizeCustomHtmlBlock(kept, { prefix: opts.prefix });
  if (!html) problemas.push("nada sobrou depois do sanitize");
  return { html, problemas };
}

export interface HomeBuildInput {
  plan: Plan;
  openings: Openings | null;
  identity: Identity | null;
  contents: HomeContents;
  /** Prefixo das classes da loja (blocos HTML). */
  prefix: string;
  /** Momento da montagem (ISO): entra no carimbo, então montar de novo invalida conferência e resumo. */
  montadaEm?: string;
}

export interface HomeBuild {
  blueprint: StoreBlueprint;
  avisos: string[];
}

/** Monta o blueprint da home: substitui a página inicial da base e mantém marca, produtos, categorias e rodapé. */
export function buildHomeBlueprint(base: StoreBlueprint, input: HomeBuildInput): HomeBuild {
  const { plan, openings, identity, contents, prefix } = input;
  const avisos: string[] = [];
  const themed = withPlanTheme(base, plan.tema);
  const sections = { ...themed.sections };
  const visible = new Set(themed.products.filter((p) => p.visible !== false).map((p) => p.id));
  const chosen = openings?.opcoes.find((o) => o.id === openings.escolhida);
  const blockOf = new Map(plan.blocos.map((b, i) => [b.id || `b${i + 1}`, b]));
  const customSections: CustomSection[] = [];
  const layout: SectionConfig[] = [];
  const builtinLabel = (id: string) => DEFAULT_SECTION_LAYOUT.find((d) => d.id === id)!;

  for (const s of homeSectionsFromPlan(plan)) {
    const block = blockOf.get(s.blockId)!;
    const content = contents[s.blockId] ?? {};
    const titulo = block.titulo?.trim() ?? "";
    let custom: CustomSection | null = null;

    if (s.kind === "hero") {
      if (!chosen?.banner) {
        avisos.push("A abertura escolhida não tem o banner (foto, título e botão); gere as aberturas de novo");
        continue;
      }
      const { titulo: headline, cta } = chosen.banner;
      let url = chosen.banner.url.trim();
      // Endereço que o blueprint não aceita (data:, longo) vira aviso, nunca exceção
      if (!/^https?:\/\//i.test(url) || !isValidBlueprintImageUrl(url)) {
        const good = firstGoodPhoto(identity);
        if (!good) {
          avisos.push(`A foto ${chosen.banner.foto} da abertura não tem endereço aceito e a loja não tem outra foto boa; gere as aberturas de novo`);
          continue;
        }
        avisos.push(`A foto ${chosen.banner.foto} da abertura não tem endereço aceito; a abertura usa a ${good.id}`);
        url = good.url;
      }
      sections.heroSlides = [
        { id: `abertura-${chosen.id}`, imageUrl: url, headline, subheadline: "", ctaText: cta, ctaHref: "#vitrines", mode: "editorial", enabled: true },
      ];
      sections.hero = { headline, subheadline: "", ctaText: cta, imageUrl: url };
    } else if (s.kind === "newsletter") {
      if (titulo) sections.newsletter = { ...sections.newsletter, headline: titulo };
    } else if (s.kind === "html") {
      const html = s.abertura ? chosen?.html : content.html;
      const clean = sanitizeCustomHtmlBlock((html ?? "").slice(0, MAX_OPENING_HTML), { prefix: s.abertura ? (chosen?.prefix ?? prefix) : prefix });
      if (!clean) {
        avisos.push(s.abertura ? "A abertura escolhida não tem HTML; gere as aberturas de novo" : `O bloco ${s.blockId} ficou sem HTML e saiu da home`);
        continue;
      }
      custom = {
        id: s.id,
        kind: "html",
        title: (titulo || (s.abertura ? "Abertura" : block.mecanismo) || "Bloco HTML").slice(0, 200),
        width: s.abertura ? "full" : "container",
        html: clean,
        prefix: (s.abertura ? (chosen?.prefix ?? prefix) : prefix).slice(0, 10),
        limeTag: s.recurso,
        mechanism: block.mecanismo?.slice(0, 120),
      };
    } else if (s.kind === "showcase") {
      const asked = content.productIds ?? [];
      const productIds = [...new Set(asked.filter((id) => visible.has(id)))];
      if (asked.length > productIds.length) avisos.push(`${asked.length - productIds.length} produto(s) que não existem saíram da lista ${s.blockId}`);
      if (!productIds.length) avisos.push(`A lista ${s.blockId} ficou sem produtos escolhidos: mostra os primeiros da loja`);
      custom = { id: s.id, kind: "showcase", title: titulo, productIds, limit: Math.min(24, Math.max(1, productIds.length || 8)) };
    } else if (s.kind === "banner") {
      let imageUrl = photoById(identity, content.foto);
      if (content.foto && !imageUrl) avisos.push(`Foto ${content.foto} do banner ${s.blockId} não existe`);
      if (!imageUrl) {
        imageUrl = firstGoodPhoto(identity)?.url;
        if (imageUrl) avisos.push(`O banner ${s.blockId} usa a primeira foto boa da loja`);
        else avisos.push(`O banner ${s.blockId} ficou sem foto da loja`);
      }
      custom = {
        id: s.id,
        kind: "banner",
        title: titulo || "Banner",
        mode: "editorial",
        imageUrl: imageUrl ?? "",
        headline: titulo,
        subheadline: "",
        ctaText: content.cta?.trim().slice(0, 60) || "Ver produtos",
        ctaHref: "#vitrines",
      };
    } else if (s.kind === "tarja") {
      const items = promiseItems(identity);
      if (!items.length) avisos.push(`A faixa de benefícios ${s.blockId} ficou vazia: nenhuma promessa conferida ou decidida`);
      custom = { id: s.id, kind: "tarja", title: titulo || "Benefícios", items: items.slice(0, 4) };
    }

    if (custom) {
      customSections.push(custom);
      layout.push({ id: s.id, label: custom.title || s.recurso, irrobaModule: CUSTOM_SECTION_MODULE_LABELS[custom.kind], enabled: true, isCustom: true, customKind: custom.kind });
    } else {
      const d = builtinLabel(s.id);
      layout.push({ ...d, enabled: true });
    }
  }

  // Nativas fora do plano ficam no layout, desligadas (o editor ainda as mostra), inclusive os depoimentos de exemplo
  for (const d of DEFAULT_SECTION_LAYOUT) {
    if (!layout.some((l) => l.id === d.id)) layout.push({ ...d, enabled: false });
  }
  sections.layout = layout;
  sections.customSections = customSections;

  // Carimbo = plano + abertura + esta montagem: a IA reescreve os blocos a cada montagem
  const build = createHash("sha256")
    .update(JSON.stringify({ montadaEm: input.montadaEm ?? null, heroSlides: sections.heroSlides ?? [], customSections }))
    .digest("hex")
    .slice(0, 12);
  const blueprint = StoreBlueprintSchema.parse({ ...themed, sections, proposalPlanHash: `${homeStamp(plan, openings)}:${build}` });
  return { blueprint, avisos };
}

/** Parte do carimbo que vem do plano e da abertura (sem a montagem). */
export function homeStampBase(stamp: string): string {
  return stamp.split(":").slice(0, 2).join(":");
}

/**
 * Carimbo da home: o hash do plano e o da abertura escolhida de onde ela saiu. Trocar a
 * abertura (ou gerar as aberturas de novo) deixa a home obsoleta, como mudar o plano.
 * O `proposalPlanHash` do blueprint acrescenta a identidade da montagem (`homeStampBase` tira).
 */
export function homeStamp(plan: Plan, openings: Openings | null): string {
  const chosen = openings?.opcoes.find((o) => o.id === openings.escolhida);
  const body = chosen ? { id: chosen.id, geradasEm: openings!.geradasEm, html: chosen.html ?? "", banner: chosen.banner ?? null, prefix: chosen.prefix } : null;
  return `${planHash(plan)}:${createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 16)}`;
}

/** Ids das seções ligadas, na ordem em que a home mostra. */
export function enabledSectionIds(bp: StoreBlueprint): string[] {
  return getNormalizedSectionLayout(bp.sections.layout, bp.sections.customSections)
    .filter((s) => s.enabled)
    .map((s) => s.id);
}

/** Trava da home: montada do plano e da abertura atuais e sem erro no validador de entrega; ordem e seções ajustadas no editor só avisam. */
export function checkHomeStage(data: Pick<WorkflowData, "plan" | "openings" | "blueprint" | "identity">): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  const { plan, openings, blueprint } = data;
  if (!plan) {
    out.erros.push("Aprove o plano antes da home");
    return out;
  }
  if (!openings?.escolhida) {
    out.erros.push("Escolha e aprove a abertura antes da home");
    return out;
  }
  if (!blueprint?.proposalPlanHash) {
    out.erros.push("Monte a home a partir do plano");
    return out;
  }
  const [planPart] = blueprint.proposalPlanHash.split(":");
  if (planPart !== planHash(plan)) out.erros.push("o plano mudou depois da home; monte de novo");
  else if (homeStampBase(blueprint.proposalPlanHash) !== homeStamp(plan, openings)) out.erros.push("a abertura mudou; monte a home de novo");

  // Ajuste manual no editor (ordem, ligar ou desligar seção) é permitido: só avisa
  const expected = homeSectionsFromPlan(plan).map((s) => s.id);
  const actual = enabledSectionIds(blueprint);
  const missing = expected.filter((id) => !actual.includes(id));
  const extra = actual.filter((id) => !expected.includes(id));
  if (missing.length) out.avisos.push(`seção do plano fora da home: ${missing.join(", ")}`);
  if (extra.length) out.avisos.push(`seção fora do plano ligada na home: ${extra.join(", ")}`);
  const kept = actual.filter((id) => expected.includes(id));
  const want = expected.filter((id) => actual.includes(id));
  if (kept.join("|") !== want.join("|")) {
    out.avisos.push(`a ordem das seções difere do plano (plano: ${want.join(", ")}; home: ${kept.join(", ")})`);
  }

  const delivery = checkDelivery(
    compileStorefrontDocument(blueprint),
    { prefixo: (blueprint.sections.customSections ?? []).flatMap((c) => (c.kind === "html" && c.prefix ? [c.prefix] : []))[0], fontes: { titulo: blueprint.theme.headingFont, texto: blueprint.theme.bodyFont }, tema: limeThemeTokens(blueprint.theme) },
    { cliente: true },
  );
  out.erros.push(...delivery.erros);
  out.avisos.push(...delivery.avisos);
  return out;
}

export interface HomeView {
  secoes: HomeSection[];
  /** A home do preview foi montada a partir do plano (de qualquer versão dele). */
  montada: boolean;
  slug: string;
}

export function homeView(plan: Plan | null, blueprint: StoreBlueprint | null | undefined, slug: string): HomeView {
  return { secoes: plan ? homeSectionsFromPlan(plan) : [], montada: Boolean(blueprint?.proposalPlanHash), slug };
}
