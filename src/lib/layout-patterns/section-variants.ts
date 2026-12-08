/**
 * Variantes visuais das seções da home. `classic` é o template nativo do LIME (o de sempre);
 * as demais não existem no LIME e saem na exportação como bloco de Conteúdo HTML.
 * Importado pelo schema do blueprint: aqui só pode haver import de tipo do blueprint.
 */
import type { StoreBlueprint } from "@/lib/types/blueprint";

export const SECTION_VARIANT_VALUES = {
  hero: ["classic", "split", "contained"],
  showcase: ["classic", "carousel", "featured"],
  tarja: ["classic", "cards", "compact"],
  testimonials: ["classic", "carousel", "quote"],
  secondaryBanner: ["classic", "split"],
  slimBanner: ["classic", "boxed"],
} as const;

export type VariantSection = keyof typeof SECTION_VARIANT_VALUES;
export type SectionVariant<K extends VariantSection> = (typeof SECTION_VARIANT_VALUES)[K][number];
export type SectionVariants = { [K in VariantSection]?: SectionVariant<K> };

export const VARIANT_SECTIONS = Object.keys(SECTION_VARIANT_VALUES) as VariantSection[];

export interface SectionVariantInfo {
  label: string;
  description: string;
  /** Existe como configuração nativa do módulo LIME (não precisa de Conteúdo HTML). */
  native: boolean;
}

export const SECTION_VARIANTS: { [K in VariantSection]: Record<SectionVariant<K>, SectionVariantInfo> } = {
  hero: {
    classic: { label: "Clássico", description: "Carrossel de banners na largura total.", native: true },
    split: { label: "Dividido", description: "Imagem de um lado, título e botão do outro.", native: false },
    contained: { label: "No container", description: "Banner com margens e cantos arredondados, texto sobre a imagem.", native: false },
  },
  showcase: {
    classic: { label: "Grade", description: "Lista de produtos em grade.", native: true },
    carousel: { label: "Carrossel", description: "Produtos em rolagem horizontal.", native: false },
    featured: { label: "Destaque", description: "Um produto grande ao lado de uma grade menor.", native: false },
  },
  tarja: {
    classic: { label: "Clássica", description: "Arte ou imagens de benefícios da loja.", native: true },
    cards: { label: "Cards", description: "Benefícios em cards com ícone.", native: false },
    compact: { label: "Faixa compacta", description: "Benefícios em uma linha fina, só texto e ícone.", native: false },
  },
  testimonials: {
    classic: { label: "Grade", description: "Avaliações em cards lado a lado.", native: true },
    carousel: { label: "Carrossel", description: "Avaliações em rolagem horizontal.", native: false },
    quote: { label: "Citação", description: "Um depoimento grande em destaque.", native: false },
  },
  secondaryBanner: {
    classic: { label: "Clássico", description: "Arte única ou editorial padrão.", native: true },
    split: { label: "Dividido", description: "Metade imagem, metade texto com botão.", native: false },
  },
  slimBanner: {
    classic: { label: "Faixa total", description: "Faixa promocional de ponta a ponta.", native: true },
    boxed: { label: "Em caixa", description: "Faixa dentro do container, com cantos do tema.", native: false },
  },
};

/** Módulo nativo do LIME que cada seção ocupa (usado na exportação). */
export const VARIANT_NATIVE_MODULE: Record<VariantSection, string> = {
  hero: "Banner Versão 2 (Banner Principal)",
  showcase: "Listas de Produtos",
  tarja: "Tarja Informativa",
  testimonials: "Avaliações",
  secondaryBanner: "Banner Versão 2 (Banner Secundário)",
  slimBanner: "Banner Versão 2 (Banner Slim)",
};

export const VARIANT_SECTION_LABELS: Record<VariantSection, string> = {
  hero: "Banner Principal",
  showcase: "Vitrines",
  tarja: "Tarja de Benefícios",
  testimonials: "Avaliações de Clientes",
  secondaryBanner: "Banner Secundário",
  slimBanner: "Banner Slim",
};

export function isSectionVariant<K extends VariantSection>(key: K, value: unknown): value is SectionVariant<K> {
  return typeof value === "string" && (SECTION_VARIANT_VALUES[key] as readonly string[]).includes(value);
}

export function isNativeVariant<K extends VariantSection>(key: K, variant: SectionVariant<K>): boolean {
  return (SECTION_VARIANTS[key] as Record<string, SectionVariantInfo>)[variant]?.native ?? true;
}

/** Variante efetiva de uma seção; ausente ou inválida = `classic`. */
export function resolveVariant<K extends VariantSection>(
  bp: Pick<StoreBlueprint, "sections">,
  key: K
): SectionVariant<K> {
  const value = (bp.sections.variants as SectionVariants | undefined)?.[key];
  return isSectionVariant(key, value) ? value : ("classic" as SectionVariant<K>);
}

/** Mínimo de produtos para a vitrine em destaque (1 grande + grade de 4). */
export const FEATURED_SHOWCASE_MIN_PRODUCTS = 5;
/** Mínimo de produtos para a vitrine em carrossel. */
export const CAROUSEL_SHOWCASE_MIN_PRODUCTS = 3;

type Tone = StoreBlueprint["brand"]["tone"];

/** Duas composições aceitas por tom; o nome da loja desempata, para lojas do mesmo tom variarem. */
export const TONE_VARIANT_PRESETS: Record<Tone, [SectionVariants, SectionVariants]> = {
  luxury: [
    { hero: "split", showcase: "classic", tarja: "compact", testimonials: "quote", secondaryBanner: "split", slimBanner: "boxed" },
    { hero: "contained", showcase: "featured", tarja: "compact", testimonials: "quote", secondaryBanner: "classic", slimBanner: "classic" },
  ],
  minimal: [
    { hero: "contained", showcase: "classic", tarja: "compact", testimonials: "quote", secondaryBanner: "split", slimBanner: "boxed" },
    { hero: "split", showcase: "carousel", tarja: "compact", testimonials: "classic", secondaryBanner: "classic", slimBanner: "boxed" },
  ],
  tech: [
    { hero: "classic", showcase: "carousel", tarja: "cards", testimonials: "carousel", secondaryBanner: "split", slimBanner: "classic" },
    { hero: "contained", showcase: "featured", tarja: "compact", testimonials: "classic", secondaryBanner: "classic", slimBanner: "boxed" },
  ],
  modern: [
    { hero: "classic", showcase: "featured", tarja: "cards", testimonials: "carousel", secondaryBanner: "split", slimBanner: "classic" },
    { hero: "split", showcase: "carousel", tarja: "classic", testimonials: "classic", secondaryBanner: "classic", slimBanner: "boxed" },
  ],
  vibrant: [
    { hero: "classic", showcase: "carousel", tarja: "cards", testimonials: "carousel", secondaryBanner: "classic", slimBanner: "classic" },
    { hero: "contained", showcase: "featured", tarja: "cards", testimonials: "quote", secondaryBanner: "split", slimBanner: "boxed" },
  ],
};

/** Hash estável (FNV-1a) para o desempate determinístico. */
export function stableHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Mistura os bits altos: sem isso o bit baixo (usado no `% 2`) só depende da paridade dos caracteres.
  h ^= h >>> 16;
  h = Math.imul(h, 0x45d9f3b);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface VariantContext {
  productCount: number;
  /** A loja tem banner principal real (não placeholder). */
  hasHeroImage: boolean;
  /** O 1º slide é arte pronta (texto na imagem): o "dividido" não teria onde pôr o texto. */
  heroIsArtwork?: boolean;
}

/** Mínimo de produtos para cada estilo de vitrine; abaixo disso vale a grade clássica. */
export function showcaseVariantFits(variant: SectionVariant<"showcase">, productCount: number): boolean {
  if (variant === "featured") return productCount >= FEATURED_SHOWCASE_MIN_PRODUCTS;
  if (variant === "carousel") return productCount >= CAROUSEL_SHOWCASE_MIN_PRODUCTS;
  return true;
}

/** Corrige variantes que não funcionam com os dados da loja. */
export function applyVariantSafety(variants: SectionVariants, ctx: VariantContext): SectionVariants {
  const out: SectionVariants = { ...variants };
  if (out.showcase && !showcaseVariantFits(out.showcase, ctx.productCount)) out.showcase = "classic";
  if ((out.hero === "split" || out.hero === "contained") && !ctx.hasHeroImage) out.hero = "classic";
  if (out.hero === "split" && ctx.heroIsArtwork) out.hero = "contained";
  return out;
}

export function pickSectionVariants(input: { tone: Tone; storeName: string } & VariantContext): SectionVariants {
  const presets = TONE_VARIANT_PRESETS[input.tone] ?? TONE_VARIANT_PRESETS.modern;
  const chosen = presets[stableHash(input.storeName.trim().toLowerCase()) % presets.length];
  return applyVariantSafety(chosen, input);
}

/** Lê variantes vindas da IA: só aceita valores conhecidos; o resto mantém `fallback`. */
export function parseSectionVariants(raw: unknown, fallback: SectionVariants): SectionVariants {
  const out: SectionVariants = { ...fallback };
  if (!raw || typeof raw !== "object") return out;
  const rec = raw as Record<string, unknown>;
  for (const key of VARIANT_SECTIONS) {
    const value = rec[key];
    if (isSectionVariant(key, value)) (out as Record<string, string>)[key] = value;
  }
  return out;
}
