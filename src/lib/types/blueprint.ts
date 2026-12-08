import { DEFAULT_COPY } from "@/lib/layout-patterns/copy";
import { LIME_ANNOUNCEMENT_DEFAULTS, LIME_HEADER_DEFAULTS } from "@/lib/layout-patterns/lime-presets";
import { SECTION_VARIANT_VALUES } from "@/lib/layout-patterns/section-variants";
import { z } from "zod";

/** Teto de URL de imagem no blueprint (URLs reais ficam bem abaixo disso). */
export const MAX_IMAGE_URL_LENGTH = 4096;

/**
 * URL de imagem gravada no blueprint: http(s), caminho relativo (/api/captures/...) ou vazio.
 * `data:` não é aceito: imagens do computador passam pelo upload (upload-image) e viram
 * /api/captures/...; nenhum fluxo atual grava data: no blueprint.
 */
export const BlueprintImageUrlSchema = z
  .string()
  .max(MAX_IMAGE_URL_LENGTH, "URL de imagem longa demais")
  .refine((v) => !/^\s*data:/i.test(v), "Imagens embutidas (data:) não são aceitas; use o upload.");

export function isValidBlueprintImageUrl(value: unknown): value is string {
  return BlueprintImageUrlSchema.safeParse(value).success;
}

/** Campos de imagem do blueprint: logoUrl e qualquer chave terminada em imageUrl. */
const IMAGE_URL_KEY = /^logoUrl$|imageUrl$/i;
/** Listas de imagens do blueprint (products[].images, benefitsBanner.siteImageUrls). */
const IMAGE_LIST_KEY = /^images$|imageUrls$/i;

/**
 * Troca por "" as URLs de imagem que o BlueprintImageUrlSchema rejeitaria (data:, longas)
 * e tira as inválidas das listas de imagens. Serve para dados vindos da página da loja e
 * para blueprints antigos já gravados: uma imagem ruim não invalida o preview inteiro.
 * Não muda nada além dos campos de imagem; devolve uma cópia.
 */
export function sanitizeBlueprintImageUrls<T>(value: T): T {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== "object") return node;
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if (IMAGE_URL_KEY.test(key) && typeof child === "string") {
        out[key] = isValidBlueprintImageUrl(child) ? child : "";
      } else if (IMAGE_LIST_KEY.test(key) && Array.isArray(child)) {
        out[key] = child.filter((item) => typeof item !== "string" || isValidBlueprintImageUrl(item));
      } else {
        out[key] = walk(child);
      }
    }
    return out;
  };
  return walk(value) as T;
}

export const ExtractedProductSchema = z.object({
  id: z.string().max(5000),
  title: z.string().max(5000),
  price: z.number().nonnegative(),
  compareAtPrice: z.number().nonnegative().optional(),
  imageUrl: z.string().max(4000000),
  images: z.array(z.string().max(4000000)).default([]),
  productUrl: z.string().max(4000000).optional(),
  category: z.string().max(5000).default("Destaques"),
  categories: z.array(z.string().max(5000)).default([]),
  description: z.string().max(5000).optional(),
  badge: z.string().max(200).optional(),
  sizes: z.array(z.string().max(200)).optional(),
});

export type ExtractedProduct = z.infer<typeof ExtractedProductSchema>;

export const ExtractedBannerSchema = z.object({
  imageUrl: z.string().max(4000000),
  alt: z.string().max(5000).optional(),
  href: z.string().max(5000).optional(),
  slot: z.enum(["hero", "slim", "secondary", "mood", "benefits"]).default("hero"),
  label: z.string().max(5000).optional(),
});

export type ExtractedBanner = z.infer<typeof ExtractedBannerSchema>;

export const ExtractedStoreDataSchema = z.object({
  sourceUrl: z.string().max(4000000),
  detectedPlatform: z.string().max(5000),
  storeName: z.string().max(5000),
  description: z.string().max(5000).optional(),
  logoUrl: z.string().max(4000000).optional(),
  faviconUrl: z.string().max(4000000).optional(),
  screenshotPath: z.string().max(5000).optional(),
  fullScreenshotPath: z.string().max(5000).optional(),
  mobileScreenshotPath: z.string().max(5000).optional(),
  mobileFullScreenshotPath: z.string().max(5000).optional(),
  tokens: z.object({
    bodyBackground: z.string().max(5000).optional(),
    bodyForeground: z.string().max(5000).optional(),
    surfaceBackground: z.string().max(5000).optional(),
    benefitsBackground: z.string().max(5000).optional(),
    announcementBackground: z.string().max(5000).optional(),
    announcementForeground: z.string().max(5000).optional(),
    headerBackground: z.string().max(5000).optional(),
    headerForeground: z.string().max(5000).optional(),
    headerIsOverlay: z.boolean().default(false),
    primaryButtonBg: z.string().max(5000).optional(),
    primaryButtonColor: z.string().max(5000).optional(),
    secondaryButtonBg: z.string().max(5000).optional(),
    secondaryButtonColor: z.string().max(5000).optional(),
    accentColor: z.string().max(5000).optional(),
    footerBackground: z.string().max(5000).optional(),
    footerForeground: z.string().max(5000).optional(),
    headingFont: z.string().max(5000).optional(),
    bodyFont: z.string().max(5000).optional(),
    borderRadiusPx: z.number().optional(),
    // Estilo do cabeçalho de origem (editor LIME, Entrega D); opcionais para dados antigos.
    headerPosition: z.string().max(50).optional(),
    navLinkForeground: z.string().max(5000).optional(),
    navLinkTransform: z.string().max(50).optional(),
    navLinkFontSizePx: z.number().optional(),
    logoWidthPx: z.number().optional(),
    logoHeightPx: z.number().optional(),
  }),
  announcementText: z.string().max(5000).optional(),
  sectionHeadings: z.array(z.string().max(5000)).default([]),
  categories: z.array(
    z.object({
      label: z.string().max(5000),
      href: z.string().max(5000),
      imageUrl: z.string().max(4000000).optional(),
      // Subcategorias do menu de origem (1 nível).
      children: z
        .array(z.object({ label: z.string().max(5000), href: z.string().max(5000) }))
        .optional(),
    })
  ),
  banners: z.array(ExtractedBannerSchema),
  products: z.array(ExtractedProductSchema),
  contacts: z.object({
    whatsapp: z.string().max(5000).optional(),
    instagram: z.string().max(5000).optional(),
    facebook: z.string().max(5000).optional(),
    email: z.string().max(5000).optional(),
    phone: z.string().max(5000).optional(),
    address: z.string().max(5000).optional(),
    cnpj: z.string().max(5000).optional(),
  }),
  /** Avisos da extração (ex.: nenhum produto/banner lido). */
  extractionWarnings: z.array(z.string().max(500)).optional(),
});

export type ExtractedStoreData = z.infer<typeof ExtractedStoreDataSchema>;

export const DesignInsightSchema = z.object({
  id: z.string().max(5000),
  category: z.enum(["palette", "contrast", "banners", "conversion"]),
  severity: z.enum(["info", "suggestion"]),
  title: z.string().max(5000),
  description: z.string().max(5000),
  actionLabel: z.string().max(5000).optional(),
  suggestedThemePatch: z
    .object({
      primaryBackground: z.string().max(5000).optional(),
      primaryForeground: z.string().max(5000).optional(),
      secondaryBackground: z.string().max(5000).optional(),
      secondaryForeground: z.string().max(5000).optional(),
      neutralBackground: z.string().max(5000).optional(),
      neutralForeground: z.string().max(5000).optional(),
      bodyForeground: z.string().max(5000).optional(),
      btnPrimaryBackground: z.string().max(5000).optional(),
      btnPrimaryColor: z.string().max(5000).optional(),
      buyBtnBackground: z.string().max(5000).optional(),
      buyBtnForeground: z.string().max(5000).optional(),
    })
    .optional(),
});

export type DesignInsight = z.infer<typeof DesignInsightSchema>;

export const HeroSlideSchema = z.object({
  id: z.string().max(5000),
  imageUrl: BlueprintImageUrlSchema,
  headline: z.string().max(5000),
  subheadline: z.string().max(5000),
  ctaText: z.string().max(5000),
  ctaHref: z.string().max(5000).default("#vitrines"),
  mode: z.enum(["artwork", "editorial"]).default("artwork"),
  enabled: z.boolean().default(true),
});

export const MoodBannerSchema = z.object({
  id: z.string().max(5000),
  title: z.string().max(5000),
  subtitle: z.string().max(5000).default(""),
  imageUrl: BlueprintImageUrlSchema,
  href: z.string().max(5000).default("#vitrines"),
  enabled: z.boolean().default(true),
});

export const SectionKeySchema = z.enum([
  "hero",
  "tarja",
  "editorialGallery",
  "slimBanner",
  "showcase1",
  "secondaryBanner",
  "editorialLookbook",
  "extraShowcases",
  "testimonials",
  "newsletter",
]);

export type SectionKey = z.infer<typeof SectionKeySchema>;

const BUILTIN_SECTION_KEYS = new Set<string>(SectionKeySchema.options);

export function isBuiltinSectionKey(id: string): id is SectionKey {
  return BUILTIN_SECTION_KEYS.has(id);
}

export const CustomSectionKindSchema = z.enum([
  "html",
  "banner",
  "slimBanner",
  "showcase",
  "gallery",
  "tarja",
  "editorialSplit",
]);

export type CustomSectionKind = z.infer<typeof CustomSectionKindSchema>;

export const CUSTOM_SECTION_MODULE_LABELS: Record<CustomSectionKind, string> = {
  html: "Conteúdo HTML",
  banner: "Banner Versão 2",
  slimBanner: "Banner Versão 2 (Slim)",
  showcase: "Listas de Produtos",
  gallery: "Conteúdo HTML · Galeria",
  tarja: "Tarja Informativa",
  editorialSplit: "Conteúdo HTML · Editorial",
};

export const CUSTOM_SECTION_TYPE_LABELS: Record<CustomSectionKind, string> = {
  html: "Bloco HTML Personalizado (IA)",
  banner: "Banner de Campanha",
  slimBanner: "Banner Slim Promocional",
  showcase: "Lista de Produtos / Vitrine",
  gallery: "Galeria de Cards",
  tarja: "Tarja de Benefícios",
  editorialSplit: "Bloco Editorial (Texto + Imagem)",
};

export const CustomHtmlSectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("html"),
  title: z.string().max(5000),
  width: z.enum(["container", "full"]).default("full"),
  html: z.string().max(150000),
});

export const CustomBannerSectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("banner"),
  title: z.string().max(5000),
  mode: z.enum(["artwork", "editorial"]).default("editorial"),
  imageUrl: BlueprintImageUrlSchema.default(""),
  headline: z.string().max(5000).default(""),
  subheadline: z.string().max(5000).default(""),
  ctaText: z.string().max(5000).default("Ver Coleção"),
  ctaHref: z.string().max(5000).default("#vitrines"),
  backgroundColor: z.string().max(5000).optional(),
  textColor: z.string().max(5000).optional(),
  heightPx: z.number().min(120).max(1000).optional(),
  widthPx: z.number().min(280).max(2560).optional(),
  objectFit: z.enum(["cover", "contain", "fill"]).optional(),
});

export const CustomSlimBannerSectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("slimBanner"),
  title: z.string().max(5000),
  mode: z.enum(["image", "designed"]).default("designed"),
  imageUrl: BlueprintImageUrlSchema.default(""),
  badgeText: z.string().max(5000).default("DESTAQUE"),
  headline: z.string().max(5000).default(""),
  ctaText: z.string().max(5000).default("Aproveitar"),
  backgroundColor: z.string().max(5000).optional(),
  textColor: z.string().max(5000).optional(),
  heightPx: z.number().min(40).max(600).optional(),
  widthPx: z.number().min(280).max(2560).optional(),
  objectFit: z.enum(["cover", "contain", "fill"]).optional(),
});

export const CustomShowcaseSectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("showcase"),
  title: z.string().max(5000),
  subtitle: z.string().max(5000).optional(),
  categoryFilter: z.string().max(5000).optional(),
  productIds: z.array(z.string().max(5000)).default([]),
  limit: z.number().min(1).max(24).default(8),
});

export const CustomGallerySectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("gallery"),
  title: z.string().max(5000),
  subtitle: z.string().max(5000).optional(),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
  cardHeightPx: z.number().min(180).max(900).optional(),
  items: z.array(MoodBannerSchema).default([]),
});

export const CustomTarjaSectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("tarja"),
  title: z.string().max(5000),
  backgroundColor: z.string().max(5000).optional(),
  textColor: z.string().max(5000).optional(),
  items: z
    .array(
      z.object({
        icon: z.string().max(500),
        title: z.string().max(5000),
        subtitle: z.string().max(5000),
      })
    )
    .default([]),
});

export const CustomEditorialSplitSectionSchema = z.object({
  id: z.string().min(1).max(120),
  kind: z.literal("editorialSplit"),
  title: z.string().max(5000),
  eyebrow: z.string().max(5000).default("Destaque"),
  headline: z.string().max(5000),
  description: z.string().max(5000).default(""),
  ctaText: z.string().max(5000).default("Explorar"),
  ctaHref: z.string().max(5000).default("#vitrines"),
  imageUrl: BlueprintImageUrlSchema.default(""),
  imageSide: z.enum(["left", "right"]).default("left"),
  backgroundColor: z.string().max(5000).optional(),
  textColor: z.string().max(5000).optional(),
});

export const CustomSectionSchema = z.discriminatedUnion("kind", [
  CustomHtmlSectionSchema,
  CustomBannerSectionSchema,
  CustomSlimBannerSectionSchema,
  CustomShowcaseSectionSchema,
  CustomGallerySectionSchema,
  CustomTarjaSectionSchema,
  CustomEditorialSplitSectionSchema,
]);

export type CustomSection = z.infer<typeof CustomSectionSchema>;

/** Variante visual por seção; valor desconhecido vira `undefined` (= clássico) em vez de invalidar. */
export const SectionVariantsSchema = z
  .object({
    hero: z.enum(SECTION_VARIANT_VALUES.hero).optional().catch(undefined),
    showcase: z.enum(SECTION_VARIANT_VALUES.showcase).optional().catch(undefined),
    tarja: z.enum(SECTION_VARIANT_VALUES.tarja).optional().catch(undefined),
    testimonials: z.enum(SECTION_VARIANT_VALUES.testimonials).optional().catch(undefined),
    secondaryBanner: z.enum(SECTION_VARIANT_VALUES.secondaryBanner).optional().catch(undefined),
    slimBanner: z.enum(SECTION_VARIANT_VALUES.slimBanner).optional().catch(undefined),
  })
  .optional()
  .catch(undefined);

export const SectionConfigSchema = z.object({
  id: z.string().min(1).max(120),
  label: z.string().max(5000),
  irrobaModule: z.string().max(5000),
  enabled: z.boolean().default(true),
  isCustom: z.boolean().optional(),
  customKind: CustomSectionKindSchema.optional(),
  /** Seção padrão excluída pela aba Seções (some da lista; "Padrão" ou "Adicionar" a restaura). */
  removed: z.boolean().optional(),
});

export type SectionConfig = z.infer<typeof SectionConfigSchema>;

export const DEFAULT_SECTION_LAYOUT: SectionConfig[] = [
  { id: "hero", label: "Banner Principal", irrobaModule: "Banner Versão 2", enabled: true },
  { id: "tarja", label: "Tarja de Benefícios", irrobaModule: "Tarja Informativa", enabled: true },
  { id: "editorialGallery", label: "Galeria Editorial", irrobaModule: "Conteúdo HTML", enabled: true },
  { id: "slimBanner", label: "Banner Slim Promocional", irrobaModule: "Banner Versão 2", enabled: true },
  { id: "showcase1", label: "Vitrine Principal", irrobaModule: "Listas de Produtos", enabled: true },
  { id: "secondaryBanner", label: "Banner Secundário", irrobaModule: "Banner Versão 2", enabled: true },
  { id: "editorialLookbook", label: "Lookbook & Manifesto", irrobaModule: "Conteúdo HTML", enabled: true },
  { id: "extraShowcases", label: "Vitrines Adicionais", irrobaModule: "Listas de Produtos", enabled: true },
  { id: "testimonials", label: "Avaliações de Clientes", irrobaModule: "Avaliações", enabled: true },
  { id: "newsletter", label: "Newsletter", irrobaModule: "Newsletter", enabled: true },
];

export function getNormalizedSectionLayout(
  layout?: SectionConfig[],
  customSections?: CustomSection[]
): SectionConfig[] {
  const customById = new Map<string, CustomSection>(
    (customSections ?? []).map((cs) => [cs.id, cs])
  );
  const hasCustomCatalog = customSections !== undefined;

  if (!layout || layout.length === 0) {
    const base = DEFAULT_SECTION_LAYOUT.map((s) => ({ ...s }));
    for (const cs of customSections ?? []) {
      base.push({
        id: cs.id,
        label: cs.title,
        irrobaModule: CUSTOM_SECTION_MODULE_LABELS[cs.kind],
        enabled: true,
        isCustom: true,
        customKind: cs.kind,
      });
    }
    return base;
  }

  const seen = new Set<string>();
  const normalized: SectionConfig[] = [];

  for (const item of layout) {
    if (seen.has(item.id)) continue;
    if (isBuiltinSectionKey(item.id)) {
      seen.add(item.id);
      normalized.push({ ...item });
      continue;
    }
    if (hasCustomCatalog) {
      const matched = customById.get(item.id);
      if (!matched) continue;
      seen.add(item.id);
      normalized.push({
        ...item,
        label: matched.title || item.label,
        irrobaModule: CUSTOM_SECTION_MODULE_LABELS[matched.kind],
        isCustom: true,
        customKind: matched.kind,
      });
    } else if (item.isCustom) {
      seen.add(item.id);
      normalized.push({ ...item });
    }
  }

  for (const def of DEFAULT_SECTION_LAYOUT) {
    if (!seen.has(def.id)) {
      seen.add(def.id);
      normalized.push({ ...def });
    }
  }

  for (const cs of customSections ?? []) {
    if (!seen.has(cs.id)) {
      seen.add(cs.id);
      normalized.push({
        id: cs.id,
        label: cs.title,
        irrobaModule: CUSTOM_SECTION_MODULE_LABELS[cs.kind],
        enabled: true,
        isCustom: true,
        customKind: cs.kind,
      });
    }
  }

  return normalized;
}

// ---------------------------------------------------------------------------
// Tema LIME (Fase 1): cabeçalho por escopo, tarja, paleta/tipografia.
// Contrato: .claude/skills/editor-tema-lime/referencia/contrato.md, seção A.
// ---------------------------------------------------------------------------

/** "#rrggbb" ou "" quando o campo aceita vazio. Validado no compilador com sanitizeCssColor. */
const LimeColorSchema = z.string().max(5000);
const OpacitySchema = z.number().min(0).max(1);
const BlurPxSchema = z.number().min(0).max(100);
const TextTransformSchema = z.enum(["none", "uppercase", "lowercase", "capitalize"]);
const DecorationSchema = z.enum(["none", "underline"]);
const FlexAlignSchema = z.enum(["flex-start", "center", "flex-end"]);
const FontSize12to18Schema = z.union([z.literal(12), z.literal(14), z.literal(16), z.literal(18)]);
const LogoSizePxSchema = z.number().min(0).max(2000);

export const HeaderScopeStyleSchema = z.object({
  position: z.enum(["relative", "sticky", "fixed"]),
  hideOnScroll: z.boolean(),
  gradientEnabled: z.boolean(),
  menu: z.object({
    background: LimeColorSchema,
    backgroundSecondary: LimeColorSchema,
    gradientStart: LimeColorSchema,
    gradientEnd: LimeColorSchema,
    opacity: OpacitySchema,
    blurPx: BlurPxSchema,
  }),
  menuHover: z.object({ background: LimeColorSchema, opacity: OpacitySchema }),
  buttons: z.object({
    background: LimeColorSchema,
    opacity: OpacitySchema,
    foreground: LimeColorSchema,
    searchForeground: LimeColorSchema,
  }),
  buttonsHover: z.object({
    background: LimeColorSchema,
    opacity: OpacitySchema,
    foreground: LimeColorSchema,
    searchForeground: LimeColorSchema,
  }),
  mobileIcons: z.object({
    background: LimeColorSchema,
    opacity: OpacitySchema,
    foreground: LimeColorSchema,
    backgroundHover: LimeColorSchema,
    opacityHover: OpacitySchema,
    foregroundHover: LimeColorSchema,
  }),
  categoryLink: z.object({
    foreground: LimeColorSchema,
    foregroundHover: LimeColorSchema,
    fontSize: FontSize12to18Schema,
    decoration: DecorationSchema,
    transform: TextTransformSchema,
    align: FlexAlignSchema,
  }),
  subcategory: z.object({
    background: LimeColorSchema,
    opacity: OpacitySchema,
    blurPx: BlurPxSchema,
    foreground: LimeColorSchema,
    fontSize: FontSize12to18Schema,
    decoration: DecorationSchema,
    transform: TextTransformSchema,
    align: FlexAlignSchema,
    bold: z.boolean(),
    italic: z.boolean(),
  }),
  logo: z.object({
    /** "" = usa brand.logoUrl. */
    url: BlueprintImageUrlSchema,
    /** "" = não renderiza #hover_logo. */
    hoverUrl: BlueprintImageUrlSchema,
    hoverFilter: z.enum(["none", "grayscale(100%) invert(1)"]),
  }),
});

export type HeaderScopeStyle = z.infer<typeof HeaderScopeStyleSchema>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** Mescla `patch` sobre `base` em profundidade (só objetos simples); `undefined` não sobrescreve. */
function deepMergeDefined(base: unknown, patch: unknown): unknown {
  if (patch === undefined) return structuredCloneJson(base);
  if (!isPlainObject(base) || !isPlainObject(patch)) return structuredCloneJson(patch);
  const out: Record<string, unknown> = { ...(structuredCloneJson(base) as Record<string, unknown>) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    out[key] = deepMergeDefined(out[key], value);
  }
  return out;
}

function structuredCloneJson(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(structuredCloneJson);
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) out[key] = structuredCloneJson(child);
  return out;
}

/**
 * Posição antiga -> [Home, demais páginas]. `overlay` só faz sentido sobre o banner da Home;
 * nas demais páginas vira `sticky`. `sticky` e `default` valem para os dois escopos.
 */
const LEGACY_POSITION_MAP: Record<
  string,
  readonly [HeaderScopeStyle["position"], HeaderScopeStyle["position"]]
> = {
  overlay: ["fixed", "sticky"],
  sticky: ["sticky", "sticky"],
  default: ["relative", "relative"],
};

const LEGACY_CATEGORY_CASE_MAP: Record<string, HeaderScopeStyle["categoryLink"]["transform"]> = {
  normal: "none",
  uppercase: "uppercase",
  lowercase: "lowercase",
  capitalize: "capitalize",
};

/** Defaults que o schema antigo aplicava a background/foreground do header. */
const LEGACY_HEADER_BACKGROUND = "#FFFFFF";
const LEGACY_HEADER_FOREGROUND = "#111827";

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const bool = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

/**
 * Converte os campos do header antigo (sem `home`) em um escopo parcial do formato novo.
 * A posição não entra aqui: depende do escopo (ver LEGACY_POSITION_MAP).
 * Botões e ícones do mobile herdam o fundo e a opacidade antigos, para um header escuro não
 * ganhar fundos brancos sob ícones claros. Opacidade 0 (header transparente) zera o blur.
 */
function migrateLegacyHeaderScope(legacy: Record<string, unknown>): Record<string, unknown> {
  const background = str(legacy.background) ?? LEGACY_HEADER_BACKGROUND;
  const foreground = str(legacy.foreground) ?? LEGACY_HEADER_FOREGROUND;
  const opacity = num(legacy.backgroundOpacity);
  const blurPx = opacity === 0 ? 0 : num(legacy.blurPx);
  const categoryCase = str(legacy.categoryCase);
  return {
    gradientEnabled: bool(legacy.gradientTransition),
    menu: { background, opacity, blurPx },
    menuHover: { background },
    buttons: { background, opacity, foreground, searchForeground: foreground },
    buttonsHover: { background, opacity, foreground, searchForeground: foreground },
    mobileIcons: {
      background,
      opacity,
      foreground,
      backgroundHover: background,
      opacityHover: opacity,
      foregroundHover: foreground,
    },
    categoryLink: {
      foreground,
      foregroundHover: str(legacy.linkHoverColor) ?? foreground,
      transform:
        categoryCase && Object.hasOwn(LEGACY_CATEGORY_CASE_MAP, categoryCase)
          ? LEGACY_CATEGORY_CASE_MAP[categoryCase]
          : undefined,
    },
    logo: legacy.highContrastLogoOnHover === true ? { hoverFilter: "grayscale(100%) invert(1)" } : undefined,
  };
}

/**
 * Normaliza `visualOverrides.header` para o formato LIME (usada no z.preprocess do schema).
 * - Header antigo (sem `home`): migra os campos legados para `filled`, `logoSize`, `home` e
 *   `otherPages` (cópia de `home`, com a posição do escopo). Os campos legados continuam no
 *   objeto: só a migração os lê.
 * - Header novo: completa o que faltar com LIME_HEADER_DEFAULTS. Sem `otherPages`, copia `home`
 *   com a posição padrão das demais páginas.
 * Função pura e idempotente; valores que não são objeto passam direto (o schema reporta o erro).
 */
export function normalizeHeaderOverrides(raw: unknown): unknown {
  if (!isPlainObject(raw)) return raw;
  const defaults = LIME_HEADER_DEFAULTS;

  if (raw.home === undefined) {
    const scope = migrateLegacyHeaderScope(raw);
    const legacyPosition = str(raw.position);
    // Sem posição antiga (ou com valor desconhecido), cada escopo usa a sua padrão.
    const [homePosition, otherPagesPosition] = (legacyPosition && Object.hasOwn(LEGACY_POSITION_MAP, legacyPosition)
      ? LEGACY_POSITION_MAP[legacyPosition]
      : undefined) || [
      defaults.home.position,
      defaults.otherPages.position,
    ];
    const home = deepMergeDefined(defaults.home, { ...scope, position: homePosition });
    const otherPages = deepMergeDefined(home, { position: otherPagesPosition });
    const logoHeightPx = num(raw.logoHeightPx);
    return {
      ...raw,
      filled: bool(raw.expanded) ?? defaults.filled,
      logoSize: deepMergeDefined(defaults.logoSize, { heightPx: logoHeightPx }),
      home,
      otherPages,
    };
  }

  const home = deepMergeDefined(defaults.home, raw.home);
  const otherPages =
    raw.otherPages === undefined
      ? deepMergeDefined(home, { position: defaults.otherPages.position })
      : deepMergeDefined(defaults.otherPages, raw.otherPages);
  return {
    ...raw,
    filled: raw.filled ?? defaults.filled,
    logoSize: deepMergeDefined(defaults.logoSize, raw.logoSize),
    home,
    otherPages,
  };
}

export const HeaderOverridesSchema = z.preprocess(
  normalizeHeaderOverrides,
  z.object({
    /** "Expandir cabeçalho": compartilhado entre os escopos. */
    filled: z.boolean(),
    /** Compartilhado; 0 = automático. */
    logoSize: z.object({
      widthPx: LogoSizePxSchema,
      heightPx: LogoSizePxSchema,
      mobileWidthPx: LogoSizePxSchema,
      mobileHeightPx: LogoSizePxSchema,
    }),
    home: HeaderScopeStyleSchema,
    otherPages: HeaderScopeStyleSchema,
    // Campos legados: aceitos como opcionais e lidos só pela migração (normalizeHeaderOverrides).
    position: z.enum(["default", "sticky", "overlay"]).optional(),
    expanded: z.boolean().optional(),
    gradientTransition: z.boolean().optional(),
    background: z.string().max(5000).optional(),
    foreground: z.string().max(5000).optional(),
    backgroundOpacity: z.number().min(0).max(1).optional(),
    blurPx: z.number().min(0).max(100).optional(),
    highContrastLogoOnHover: z.boolean().optional(),
    categoryCase: z.enum(["normal", "uppercase", "lowercase", "capitalize"]).optional(),
    logoHeightPx: z.number().min(20).max(140).optional(),
    linkHoverColor: z.string().max(5000).optional(),
    linkHoverStyle: z.enum(["underline", "bottom-bar", "pill", "color-only"]).optional(),
    linkHoverBackground: z.string().max(5000).optional(),
  })
);

export type HeaderOverrides = z.infer<typeof HeaderOverridesSchema>;

export const PaletteIdSchema = z.enum([
  "default",
  "orange",
  "indigo",
  "emerald",
  "terracotta",
  "sand",
  "custom",
]);
export type PaletteId = z.infer<typeof PaletteIdSchema>;

export const TypographyPresetIdSchema = z.enum([
  "default",
  "modern",
  "classic",
  "clean",
  "strong",
  "friendly",
  "custom",
]);
export type TypographyPresetId = z.infer<typeof TypographyPresetIdSchema>;

const TextAlignSchema = z.enum(["left", "center", "right"]);

export const ThemeTypographySchema = z.object({
  title: z
    .object({
      sizePx: z
        .union([
          z.literal(14),
          z.literal(16),
          z.literal(18),
          z.literal(20),
          z.literal(22),
          z.literal(24),
          z.literal(32),
        ])
        .default(24),
      transform: TextTransformSchema.default("none"),
      align: TextAlignSchema.default("center"),
      bold: z.boolean().default(true),
      italic: z.boolean().default(false),
      underline: z.boolean().default(false),
    })
    .default({}),
  text: z
    .object({
      sizePx: FontSize12to18Schema.default(14),
      transform: TextTransformSchema.default("none"),
      align: TextAlignSchema.default("left"),
      bold: z.boolean().default(false),
      italic: z.boolean().default(false),
      underline: z.boolean().default(false),
    })
    .default({}),
});

export type ThemeTypography = z.infer<typeof ThemeTypographySchema>;

export const CategoryChildSchema = z.object({
  label: z.string().max(5000),
  href: z.string().max(5000),
  imageUrl: BlueprintImageUrlSchema.optional(),
});

export const StoreBlueprintSchema = z.object({
  brand: z.object({
    name: z.string().max(5000).min(1),
    logoUrl: BlueprintImageUrlSchema,
    niche: z.string().max(5000),
    tone: z.enum(["modern", "luxury", "vibrant", "minimal", "tech"]),
  }),
  theme: z.object({
    primaryBackground: z.string().max(5000),
    primaryForeground: z.string().max(5000),
    secondaryBackground: z.string().max(5000),
    secondaryForeground: z.string().max(5000),
    neutralBackground: z.string().max(5000),
    neutralForeground: z.string().max(5000),
    bodyBackground: z.string().max(5000),
    bodyForeground: z.string().max(5000),
    btnPrimaryBackground: z.string().max(5000),
    btnPrimaryColor: z.string().max(5000),
    btnPrimaryBorder: z.string().max(5000).default("transparent"),
    btnSecondaryBackground: z.string().max(5000),
    btnSecondaryColor: z.string().max(5000),
    btnSecondaryBorder: z.string().max(5000).default("#111827"),
    btnSecondaryOutline: z.boolean(),
    headingFont: z.string().max(5000),
    bodyFont: z.string().max(5000),
    radius: z.enum(["none", "small", "medium", "large"]),
    headerLayout: z.enum(["layout-1", "layout-2", "layout-3"]),
    /** Paleta da tela Configurações; blueprints antigos ficam em "custom" (cores próprias). */
    colorPalette: PaletteIdSchema.default("custom"),
    typographyPreset: TypographyPresetIdSchema.default("custom"),
    typography: ThemeTypographySchema.default({}),
  }),
  visualOverrides: z.object({
    announcement: z
      .object({
        background: z.string().max(5000),
        foreground: z.string().max(5000),
        messages: z.array(z.string().max(5000)).optional(),
        rollingEnabled: z.boolean().optional(),
        intervalSeconds: z.number().min(1).max(30).optional(),
        transitionMode: z.enum(["slide-up", "slide-horizontal", "fade"]).optional(),
        opacity: OpacitySchema.default(LIME_ANNOUNCEMENT_DEFAULTS.opacity),
        /** null = segue o arredondamento do tema (0 com header.filled). */
        radiusPx: z.number().min(0).max(200).nullable().default(LIME_ANNOUNCEMENT_DEFAULTS.radiusPx),
        fontSizePx: FontSize12to18Schema.default(LIME_ANNOUNCEMENT_DEFAULTS.fontSizePx),
        transform: TextTransformSchema.default(LIME_ANNOUNCEMENT_DEFAULTS.transform),
        decoration: DecorationSchema.default(LIME_ANNOUNCEMENT_DEFAULTS.decoration),
        bold: z.boolean().default(LIME_ANNOUNCEMENT_DEFAULTS.bold),
        italic: z.boolean().default(LIME_ANNOUNCEMENT_DEFAULTS.italic),
      })
      .default({ background: "#111827", foreground: "#FFFFFF" }),
    header: HeaderOverridesSchema,
    banner: z.object({
      width: z.enum(["full", "container"]),
      customWidthPx: z.number().min(280).max(2560).optional(),
      heightPx: z.number().min(120).max(1200).optional(),
      objectFit: z.enum(["cover", "contain", "fill"]).optional(),
    }),
    productCard: z.object({
      listWidth: z.enum(["container", "full"]),
      titleAlign: z.enum(["left", "center", "right"]),
      cardBackground: z.string().max(5000),
      paddingX: z.union([z.literal(8), z.literal(16), z.literal(24), z.literal(40)]),
      buyBtnBackground: z.string().max(5000),
      buyBtnForeground: z.string().max(5000),
      buyBtnBorder: z.string().max(5000).default("transparent"),
      priceColor: z.string().max(5000).default("#111827"),
      oldPriceColor: z.string().max(5000).default("#9CA3AF"),
    }),
    pageProduct: z.object({
      galleryOrientation: z.enum(["vertical", "horizontal"]),
      buyButtonText: z.string().max(5000),
    }),
    footer: z.object({
      width: z.enum(["container", "full"]),
      background: z.string().max(5000),
      foreground: z.string().max(5000).default("#FFFFFF"),
      legalBackground: z.string().max(5000),
      legalForeground: z.string().max(5000),
    }),
  }),
  sections: z.object({
    announcementText: z.string().max(5000),
    categories: z.array(
      z.object({
        label: z.string().max(5000),
        href: z.string().max(5000),
        imageUrl: BlueprintImageUrlSchema.optional(),
        /** Subcategorias (só 1 nível na Fase 1). */
        children: z.array(CategoryChildSchema).default([]),
      })
    ),
    hero: z.object({
      headline: z.string().max(5000),
      subheadline: z.string().max(5000),
      ctaText: z.string().max(5000),
      imageUrl: BlueprintImageUrlSchema,
    }),
    heroSlides: z.array(HeroSlideSchema).default([]),
    benefitsBanner: z
      .object({
        mode: z.enum(["site-images", "custom-image", "generated-art", "cards"]).default("generated-art"),
        backgroundColor: z.string().max(5000).default("#F4F4F5"),
        textColor: z.string().max(5000).default("#111827"),
        siteImageUrls: z.array(BlueprintImageUrlSchema).default([]),
        customImageUrl: BlueprintImageUrlSchema.optional(),
        maxHeightPx: z.number().min(36).max(400).optional(),
        maxWidthPx: z.number().min(280).max(1920).optional(),
        fullWidth: z.boolean().optional(),
        paddingY: z.number().min(0).max(48).optional(),
      })
      .optional(),
    slimBanner: z
      .object({
        enabled: z.boolean().default(true),
        mode: z.enum(["image", "designed"]).default("designed"),
        imageUrl: BlueprintImageUrlSchema.default(""),
        badgeText: z.string().max(5000).default(DEFAULT_COPY.slimBadge),
        headline: z.string().max(5000).default("Ganhe 5% OFF no PIX e parcelamento sem juros"),
        ctaText: z.string().max(5000).default("Aproveitar"),
        backgroundColor: z.string().max(5000).default("#111827"),
        textColor: z.string().max(5000).default("#FFFFFF"),
        heightPx: z.number().min(40).max(600).optional(),
        widthPx: z.number().min(280).max(2560).optional(),
        objectFit: z.enum(["cover", "contain", "fill"]).optional(),
      })
      .optional(),
    moodSectionTitle: z.string().max(5000).default("Navegue por Estilo & Categorias"),
    moodCardHeightPx: z.number().min(180).max(900).optional(),
    moodBanners: z.array(MoodBannerSchema).default([]),
    secondaryBanner: z
      .object({
        enabled: z.boolean().default(true),
        mode: z.enum(["artwork", "editorial"]).default("editorial"),
        imageUrl: BlueprintImageUrlSchema.default(""),
        headline: z.string().max(5000).default("Descubra os mais desejados da coleção"),
        subheadline: z.string().max(5000).default("Qualidade, conforto e design selecionados para você."),
        ctaText: z.string().max(5000).default("Explorar Coleção"),
        backgroundColor: z.string().max(5000).default("#111827"),
        textColor: z.string().max(5000).default("#FFFFFF"),
        heightPx: z.number().min(120).max(1000).optional(),
        widthPx: z.number().min(280).max(2560).optional(),
        objectFit: z.enum(["cover", "contain", "fill"]).optional(),
      })
      .optional(),
    promoStripText: z.string().max(5000),
    benefits: z.array(
      z.object({
        icon: z.string().max(5000),
        title: z.string().max(5000),
        subtitle: z.string().max(5000),
      })
    ),
    showcases: z.array(
      z.object({
        title: z.string().max(5000),
        subtitle: z.string().max(5000).optional(),
        productIds: z.array(z.string().max(5000)),
      })
    ),
    testimonialsTitle: z.string().max(5000).default("Quem compra recomenda"),
    /** true quando os depoimentos são exemplos gerados (heurística/IA), não avaliações reais. */
    testimonialsIllustrative: z.boolean().default(false),
    testimonials: z.array(
      z.object({
        author: z.string().max(5000),
        rating: z.number().min(1).max(5),
        comment: z.string().max(5000),
      })
    ),
    lookbook: z
      .object({
        eyebrow: z.string().max(5000).default("01 / Manifesto"),
        headline: z.string().max(5000).optional(),
        description: z.string().max(5000).optional(),
        ctaText: z.string().max(5000).optional(),
        mainImageUrl: BlueprintImageUrlSchema.default(""),
        insetImageUrl: BlueprintImageUrlSchema.default(""),
      })
      .optional(),
    newsletter: z
      .object({
        headline: z.string().max(5000).optional(),
        subheadline: z.string().max(5000).optional(),
        placeholder: z.string().max(5000).optional(),
        ctaText: z.string().max(5000).optional(),
      })
      .optional(),
    layout: z.array(SectionConfigSchema).optional(),
    variants: SectionVariantsSchema,
    customSections: z.array(CustomSectionSchema).optional(),
    editorialGalleryCustomHtml: z.string().max(150000).optional(),
    editorialLookbookCustomHtml: z.string().max(150000).optional(),
  }),
  products: z.array(
    z.object({
      id: z.string().max(5000),
      title: z.string().max(5000),
      price: z.number().nonnegative(),
      compareAtPrice: z.number().nonnegative().optional(),
      imageUrl: BlueprintImageUrlSchema,
      images: z.array(BlueprintImageUrlSchema).default([]),
      category: z.string().max(5000),
      categories: z.array(z.string().max(5000)).default([]),
      installmentsText: z.string().max(5000).optional(),
      description: z.string().max(5000).optional(),
      visible: z.boolean().default(true),
    })
  ),
  footer: z.object({
    aboutText: z.string().max(5000),
    whatsapp: z.string().max(5000).optional(),
    instagram: z.string().max(5000).optional(),
    facebook: z.string().max(5000).optional(),
    email: z.string().max(5000).optional(),
    phone: z.string().max(5000).optional(),
    address: z.string().max(5000).optional(),
    openingHours: z.string().max(5000).optional(),
    ownerName: z.string().max(5000).optional(),
    cnpj: z.string().max(5000).optional(),
    cityState: z.string().max(5000).optional(),
    institutionalLinks: z
      .array(
        z.object({
          label: z.string().max(500),
          href: z.string().max(2000).default("#"),
        })
      )
      .optional(),
    accountLinks: z
      .array(
        z.object({
          label: z.string().max(500),
          href: z.string().max(2000).default("#"),
        })
      )
      .optional(),
    showPaymentSeals: z.boolean().optional(),
    showShippingSeals: z.boolean().optional(),
    showSecuritySeals: z.boolean().optional(),
    legalText: z.string().max(5000).optional(),
  }),
  designInsights: z.array(DesignInsightSchema).default([]),
});

export type StoreBlueprint = z.infer<typeof StoreBlueprintSchema>;

export interface HtmlBlockExport {
  id: string;
  name: string;
  moduleTitle: string;
  recommendedWidth: "Padrão do site (1280px)" | "Largura Total";
  placementNote: string;
  html: string;
}

export interface CompiledExport {
  limeSettings: Array<{
    section: string;
    field: string;
    value: string;
  }>;
  themeVisualChecklist: Array<{
    section: string;
    controls: Array<{ label: string; value: string }>;
  }>;
  bannerModulesChecklist: Array<{
    slotName: string;
    bannerType: "Carrossel" | "Grade";
    moduleType: string;
    recommendedSize: string;
    imageUrl: string;
    notes: string;
  }>;
  tarjaChecklist: {
    moduleName: string;
    itemLayout: "Apenas Imagem" | "Horizontal" | "Vertical";
    visibleDesktop: number;
    visibleTablet: number;
    visibleMobile: number;
    items: Array<{ title: string; description: string; imageUrl?: string }>;
    notes: string;
  };
  productListsChecklist: Array<{
    title: string;
    sourceType: string;
    displayMode: "Carrossel" | "Grade";
    desktopItems: number;
    mobileItems: number;
    titleAlign: string;
    limit: number;
  }>;
  htmlBlocks: HtmlBlockExport[];
  customCss: string;
}
