import { isApparelText, isFootwearText } from "@/lib/catalog/niche";
import { safeJsonForScript, sanitizeCssColor, sanitizeFontName, sanitizeUrl } from "../sanitize";
import { FONT_FALLBACKS, LIME_ANNOUNCEMENT_DEFAULTS, LIME_HEADER_DEFAULTS, PALETTE } from "@/lib/layout-patterns";
import type { HeaderScopeStyle, StoreBlueprint } from "@/lib/types/blueprint";
import { RADIUS_MAP } from "./helpers";

/**
 * Valores derivados do blueprint (cores sanitizadas, tipografia, cabeçalho, banner,
 * barra de aviso e variações da PDP) compartilhados pelo CSS, pelas seções e pelo runtime.
 */
export function buildStorefrontContext(bp: StoreBlueprint) {
  const primaryBg = sanitizeCssColor(bp.theme.primaryBackground, PALETTE.ink);
  const primaryFg = sanitizeCssColor(bp.theme.primaryForeground, PALETTE.white);
  const secondaryBg = sanitizeCssColor(bp.theme.secondaryBackground, PALETTE.footerDark);
  const secondaryFg = sanitizeCssColor(bp.theme.secondaryForeground, PALETTE.white);
  const neutralBg = sanitizeCssColor(bp.theme.neutralBackground, PALETTE.neutralSurface);
  const neutralFg = sanitizeCssColor(bp.theme.neutralForeground, PALETTE.ink);
  const bodyBg = sanitizeCssColor(bp.theme.bodyBackground, PALETTE.white);
  const bodyFg = sanitizeCssColor(bp.theme.bodyForeground, PALETTE.ink);

  const btnPrimaryBg = sanitizeCssColor(bp.theme.btnPrimaryBackground, primaryBg);
  const btnPrimaryFg = sanitizeCssColor(bp.theme.btnPrimaryColor, primaryFg);
  const btnPrimaryBorder = sanitizeCssColor(bp.theme.btnPrimaryBorder, "transparent");
  const btnSecBg = sanitizeCssColor(bp.theme.btnSecondaryBackground, PALETTE.ink);
  const btnSecFg = sanitizeCssColor(bp.theme.btnSecondaryColor, PALETTE.white);
  const btnSecBorder = sanitizeCssColor(bp.theme.btnSecondaryBorder, primaryBg);

  const announcementBg = sanitizeCssColor(bp.visualOverrides.announcement?.background, PALETTE.ink);
  const announcementFg = sanitizeCssColor(bp.visualOverrides.announcement?.foreground, PALETTE.white);
  // Cores-resumo do cabeçalho (variáveis legadas de :root): saem do escopo Home do formato LIME.
  const homeHeader = bp.visualOverrides.header.home ?? LIME_HEADER_DEFAULTS.home;
  const headerBg = sanitizeCssColor(homeHeader.menu.background, bodyBg);
  const headerFg = sanitizeCssColor(homeHeader.buttons.foreground, bodyFg);

  const headingFont = sanitizeFontName(bp.theme.headingFont, FONT_FALLBACKS.heading);
  const bodyFont = sanitizeFontName(bp.theme.bodyFont, FONT_FALLBACKS.body);
  const radiusCss = RADIUS_MAP[bp.theme.radius].css;

  const cardBg = sanitizeCssColor(bp.visualOverrides.productCard.cardBackground, PALETTE.white);
  const cardPaddingX = bp.visualOverrides.productCard.paddingX;
  const buyBg = sanitizeCssColor(bp.visualOverrides.productCard.buyBtnBackground, btnPrimaryBg);
  const buyFg = sanitizeCssColor(bp.visualOverrides.productCard.buyBtnForeground, btnPrimaryFg);
  const buyBorder = sanitizeCssColor(bp.visualOverrides.productCard.buyBtnBorder, "transparent");
  const priceColor = sanitizeCssColor(bp.visualOverrides.productCard.priceColor, bodyFg);
  const oldPriceColor = sanitizeCssColor(bp.visualOverrides.productCard.oldPriceColor, PALETTE.oldPrice);

  const footerBg = sanitizeCssColor(bp.visualOverrides.footer.background, secondaryBg);
  const footerFg = sanitizeCssColor(bp.visualOverrides.footer.foreground, secondaryFg);
  const legalBg = sanitizeCssColor(bp.visualOverrides.footer.legalBackground, PALETTE.legalDark);
  const legalFg = sanitizeCssColor(bp.visualOverrides.footer.legalForeground, PALETTE.white);

  const visibleProducts = bp.products.filter((p) => p.visible !== false);

  const fontsParam = Array.from(new Set([headingFont, bodyFont]))
    .map((f) => `family=${encodeURIComponent(f)}:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700`)
    .join("&");

  const navHoverColor = sanitizeCssColor(homeHeader.categoryLink.foregroundHover, primaryBg);
  const navHoverBg = "rgba(0, 0, 0, 0.07)";

  const heroHeightPx = bp.visualOverrides.banner.heightPx
    ? Math.min(1200, Math.max(120, Math.round(bp.visualOverrides.banner.heightPx)))
    : null;
  const heroCustomWidthPx = bp.visualOverrides.banner.customWidthPx
    ? Math.min(2560, Math.max(280, Math.round(bp.visualOverrides.banner.customWidthPx)))
    : null;
  const heroFit = bp.visualOverrides.banner.objectFit ?? "cover";

  const rawAnnouncementMsgs = (bp.visualOverrides.announcement.messages ?? [])
    .map((m) => m.trim())
    .filter(Boolean);
  const announcementMessages =
    rawAnnouncementMsgs.length > 0 ? rawAnnouncementMsgs : [bp.sections.announcementText];
  const announcementRolling =
    bp.visualOverrides.announcement.rollingEnabled ?? announcementMessages.length > 1;
  const announcementIntervalMs =
    Math.min(30, Math.max(1, bp.visualOverrides.announcement.intervalSeconds ?? 4)) * 1000;
  const announcementTransition = bp.visualOverrides.announcement.transitionMode ?? "slide-up";

  // Detect appropriate variations for PDP by niche and product/category context
  const nicheLower = bp.brand.niche.toLowerCase();
  const productContext =
    visibleProducts
      .slice(0, 12)
      .map((p) => `${p.category || ""} ${p.title || ""}`)
      .join(" ")
      .toLowerCase() +
    " " +
    bp.sections.categories
      .map((c) => c.label)
      .join(" ")
      .toLowerCase();
  const fullVariationContext = `${nicheLower} ${productContext}`;
  const isFootwear = isFootwearText(fullVariationContext);
  const isApparel = isApparelText(fullVariationContext);
  const variationSizes =
    isFootwear && !/vestido|blusa|blazer|camiseta/.test(productContext)
      ? ["34", "35", "36", "37", "38", "39", "40"]
      : isApparel
        ? ["PP", "P", "M", "G", "GG"]
        : isFootwear
          ? ["34", "35", "36", "37", "38", "39", "40"]
          : ["Padrão"];

  const sanitizedProducts = visibleProducts.map((p) => ({
    ...p,
    imageUrl: sanitizeUrl(p.imageUrl, ""),
    images: (p.images && p.images.length > 0 ? p.images : [p.imageUrl])
      .map((u) => sanitizeUrl(u, ""))
      .filter(Boolean),
    categories: p.categories && p.categories.length > 0 ? p.categories : [p.category],
  }));
  const safeProductsJson = safeJsonForScript(sanitizedProducts);
  const safeCategoriesJson = safeJsonForScript(bp.sections.categories.map((c) => c.label));

  const header = buildLimeHeaderContext(bp);

  return {
    header,
    primaryBg,
    primaryFg,
    secondaryBg,
    secondaryFg,
    neutralBg,
    neutralFg,
    bodyBg,
    bodyFg,
    btnPrimaryBg,
    btnPrimaryFg,
    btnPrimaryBorder,
    btnSecBg,
    btnSecFg,
    btnSecBorder,
    announcementBg,
    announcementFg,
    headerBg,
    headerFg,
    headingFont,
    bodyFont,
    radiusCss,
    cardBg,
    cardPaddingX,
    buyBg,
    buyFg,
    buyBorder,
    priceColor,
    oldPriceColor,
    footerBg,
    footerFg,
    legalBg,
    legalFg,
    fontsParam,
    navHoverColor,
    navHoverBg,
    typographyVars: limeTypographyVars(bp),
    heroHeightPx,
    heroCustomWidthPx,
    heroFit,
    announcementMessages,
    announcementRolling,
    announcementIntervalMs,
    announcementTransition,
    variationSizes,
    safeProductsJson,
    safeCategoriesJson,
  };
}

export type StorefrontContext = ReturnType<typeof buildStorefrontContext>;

const TITLE_SIZES: readonly number[] = [14, 16, 18, 20, 22, 24, 32];
const TEXT_SIZES: readonly number[] = [12, 14, 16, 18];
const TEXT_ALIGNS = ["left", "center", "right"] as const;
type TypographyGroupInput = {
  sizePx?: number;
  transform?: string;
  align?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
};
const TYPOGRAPHY_DEFAULTS = {
  title: { sizePx: 24, bold: true },
  text: { sizePx: 14, bold: false },
} as const;

/**
 * Variáveis `--title-*` e `--text-*` de `theme.typography` (tela Configurações, `typography_data`).
 * Os valores passam por listas fechadas: nada do blueprint entra cru no CSS.
 */
export function limeTypographyVars(bp: StoreBlueprint): string[] {
  const t = bp.theme.typography;
  const group = (prefix: "title" | "text", g: TypographyGroupInput | undefined, sizes: readonly number[]) => {
    const d = TYPOGRAPHY_DEFAULTS[prefix];
    const size = typeof g?.sizePx === "number" && sizes.includes(g.sizePx) ? g.sizePx : d.sizePx;
    const bold = typeof g?.bold === "boolean" ? g.bold : d.bold;
    return [
      `--${prefix}-font-size: ${size}px;`,
      `--${prefix}-text-transform: ${pickEnum(g?.transform, TEXT_TRANSFORMS, "none")};`,
      `--${prefix}-text-align: ${pickEnum(g?.align, TEXT_ALIGNS, "left")};`,
      `--${prefix}-font-weight: ${bold ? 700 : 400};`,
      `--${prefix}-font-style: ${g?.italic === true ? "italic" : "normal"};`,
      `--${prefix}-text-decoration: ${g?.underline === true ? "underline" : "none"};`,
    ];
  };
  return [...group("title", t?.title, TITLE_SIZES), ...group("text", t?.text, TEXT_SIZES)];
}

// ---------------------------------------------------------------------------
// Cabeçalho LIME: variáveis CSS por escopo (Home / demais páginas), tarja e logos.
// Nomes conforme .claude/skills/editor-tema-lime/referencia/contrato.md (tabela A.5).
// ---------------------------------------------------------------------------

type HeaderLayout = StoreBlueprint["theme"]["headerLayout"];
type ThemeRadius = StoreBlueprint["theme"]["radius"];

/** Valor só se estiver na lista; senão o fallback (o compilador não confia no blueprint). */
function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

/** Opacidade 0..1 com até 2 casas, para a declaração `-opacity`. */
function cssOpacity(value: unknown, fallback = 1): number {
  return Math.round(clampNumber(value, 0, 1, fallback) * 100) / 100;
}

/**
 * Cor no padrão do editor LIME: `--<nome>-hex`, `--<nome>-opacity` e
 * `--<nome>: color-mix(in srgb, <hex> <opacidade*100>%, transparent)`.
 */
function limeColorDecls(name: string, color: unknown, fallback: string, opacity: unknown = 1): string[] {
  const hex = sanitizeCssColor(typeof color === "string" ? color : undefined, fallback);
  const op = cssOpacity(opacity);
  return [
    `--${name}-hex: ${hex};`,
    `--${name}-opacity: ${op};`,
    `--${name}: color-mix(in srgb, ${hex} ${Math.round(op * 100)}%, transparent);`,
  ];
}

const TEXT_TRANSFORMS = ["none", "uppercase", "lowercase", "capitalize"] as const;
const DECORATIONS = ["none", "underline"] as const;
const FLEX_ALIGNS = ["flex-start", "center", "flex-end"] as const;
const FONT_SIZES: readonly number[] = [12, 14, 16, 18];
const HEADER_POSITIONS = ["relative", "sticky", "fixed"] as const;
const LOGO_FILTERS = ["none", "grayscale(100%) invert(1)"] as const;

function fontSizePx(value: unknown, fallback: number): string {
  return `${typeof value === "number" && FONT_SIZES.includes(value) ? value : fallback}px`;
}

/**
 * Declarações CSS (sem seletor) de um escopo do cabeçalho LIME. O CSS as coloca em
 * `.common-home` (Home) e `body:not(.common-home)` (demais páginas).
 */
export function limeHeaderVars(scope: HeaderScopeStyle | undefined, isHome = true): string[] {
  const d = isHome ? LIME_HEADER_DEFAULTS.home : LIME_HEADER_DEFAULTS.otherPages;
  const s = scope ?? d;
  const menu = s.menu ?? d.menu;
  const menuHover = s.menuHover ?? d.menuHover;
  const buttons = s.buttons ?? d.buttons;
  const buttonsHover = s.buttonsHover ?? d.buttonsHover;
  const mobile = s.mobileIcons ?? d.mobileIcons;
  const link = s.categoryLink ?? d.categoryLink;
  const sub = s.subcategory ?? d.subcategory;
  const logo = s.logo ?? d.logo;

  const decls: string[] = [
    `--header-position: ${pickEnum(s.position, HEADER_POSITIONS, d.position)};`,
    `--header-hide-on-scroll: ${s.hideOnScroll ? 1 : 0};`,
    // Fundo transparente (opacidade 0) não tem desfoque (contrato D).
    `--header-background-blur: ${cssOpacity(menu.opacity) === 0 ? 0 : clampNumber(menu.blurPx, 0, 100, d.menu.blurPx)}px;`,
    ...limeColorDecls("headerContent-background", menu.background, d.menu.background, menu.opacity),
  ];
  // "Cor de fundo secundária" (menu.backgroundSecondary) não é emitida: efeito no LIME não confirmado (contrato D).
  decls.push(
    ...limeColorDecls("headerContent-gradient-start", menu.gradientStart, d.menu.gradientStart),
    ...limeColorDecls("headerContent-gradient-end", menu.gradientEnd, d.menu.gradientEnd),
    ...limeColorDecls("headerContent-background-hover", menuHover.background, d.menuHover.background, menuHover.opacity),
    ...limeColorDecls("headerContent-btn-background", buttons.background, d.buttons.background, buttons.opacity),
    ...limeColorDecls("headerContent-btn-foreground", buttons.foreground, d.buttons.foreground),
    ...limeColorDecls("search-foreground", buttons.searchForeground, d.buttons.searchForeground),
    ...limeColorDecls(
      "headerContent-btn-background-hover",
      buttonsHover.background,
      d.buttonsHover.background,
      buttonsHover.opacity
    ),
    ...limeColorDecls("headerContent-btn-foreground-hover", buttonsHover.foreground, d.buttonsHover.foreground),
    ...limeColorDecls("search-foreground-hover", buttonsHover.searchForeground, d.buttonsHover.searchForeground),
    ...limeColorDecls("mobileHeaderIcon-background", mobile.background, d.mobileIcons.background, mobile.opacity),
    ...limeColorDecls("mobileHeaderIcon-foreground", mobile.foreground, d.mobileIcons.foreground),
    ...limeColorDecls(
      "mobileHeaderIcon-background-hover",
      mobile.backgroundHover,
      d.mobileIcons.backgroundHover,
      mobile.opacityHover
    ),
    ...limeColorDecls("mobileHeaderIcon-foreground-hover", mobile.foregroundHover, d.mobileIcons.foregroundHover),
    ...limeColorDecls("categoryLink-foreground", link.foreground, d.categoryLink.foreground),
    ...limeColorDecls("categoryLink-foreground-hover", link.foregroundHover, d.categoryLink.foregroundHover),
    `--categoryLink-font-size: ${fontSizePx(link.fontSize, d.categoryLink.fontSize)};`,
    `--categoryLink-text-decoration: ${pickEnum(link.decoration, DECORATIONS, d.categoryLink.decoration)};`,
    `--categoryLink-text-transform: ${pickEnum(link.transform, TEXT_TRANSFORMS, d.categoryLink.transform)};`,
    `--categoryLink-align: ${pickEnum(link.align, FLEX_ALIGNS, d.categoryLink.align)};`,
    ...limeColorDecls("subcategory-background", sub.background, d.subcategory.background, sub.opacity),
    `--subcategory-background-blur: ${clampNumber(sub.blurPx, 0, 100, d.subcategory.blurPx)}px;`,
    ...limeColorDecls("subcategory-foreground", sub.foreground, d.subcategory.foreground),
    `--subcategory-font-size: ${fontSizePx(sub.fontSize, d.subcategory.fontSize)};`,
    `--subcategory-text-decoration: ${pickEnum(sub.decoration, DECORATIONS, d.subcategory.decoration)};`,
    `--subcategory-text-transform: ${pickEnum(sub.transform, TEXT_TRANSFORMS, d.subcategory.transform)};`,
    `--subcategory-align: ${pickEnum(sub.align, FLEX_ALIGNS, d.subcategory.align)};`,
    `--subcategory-font-weight: ${sub.bold ? 700 : 400};`,
    `--subcategory-font-style: ${sub.italic ? "italic" : "normal"};`,
    `--logo-filter: ${pickEnum(logo.hoverFilter, LOGO_FILTERS, d.logo.hoverFilter)};`
  );
  return decls;
}

/** Tamanho do logo (compartilhado). 0 = automático: altura de 40px e largura proporcional. */
export function limeLogoSizeVars(bp: StoreBlueprint): string[] {
  const size = bp.visualOverrides.header.logoSize ?? LIME_HEADER_DEFAULTS.logoSize;
  const px = (v: unknown) => Math.round(clampNumber(v, 0, 2000, 0));
  const w = px(size.widthPx);
  const h = px(size.heightPx);
  const mw = px(size.mobileWidthPx);
  const mh = px(size.mobileHeightPx);
  const decls = [`--logo-width: ${w > 0 ? `${w}px` : "auto"};`, `--logo-height: ${h > 0 ? `${h}px` : "40px"};`];
  if (mw > 0) decls.push(`--logo-mobile-width: ${mw}px;`);
  if (mh > 0) decls.push(`--logo-mobile-height: ${mh}px;`);
  return decls;
}

/** Variáveis `--overline-*` da tarja (sem escopo: valem para todas as páginas). */
export function limeOverlineVars(bp: StoreBlueprint): string[] {
  const a = bp.visualOverrides.announcement;
  const d = LIME_ANNOUNCEMENT_DEFAULTS;
  const decls = [
    ...limeColorDecls("overline-background", a?.background, d.background, a?.opacity ?? d.opacity),
    ...limeColorDecls("overline-foreground", a?.foreground, d.foreground),
    `--overline-font-size: ${fontSizePx(a?.fontSizePx, d.fontSizePx)};`,
    `--overline-text-transform: ${pickEnum(a?.transform, TEXT_TRANSFORMS, d.transform)};`,
    `--overline-text-decoration: ${pickEnum(a?.decoration, DECORATIONS, d.decoration)};`,
    `--overline-font-weight: ${a?.bold ? 700 : 400};`,
    `--overline-font-style: ${a?.italic ? "italic" : "normal"};`,
  ];
  if (typeof a?.radiusPx === "number" && Number.isFinite(a.radiusPx)) {
    decls.push(`--overline-radius: ${Math.round(clampNumber(a.radiusPx, 0, 200, 0))}px;`);
  }
  return decls;
}

/**
 * Raios do LIME por arredondamento do tema. O LIME usa 80px (pílula) como padrão de
 * --btn-radius/--default-radius e 0 com `radius-none`; os intermediários seguem o RADIUS_CSS.
 */
const LIME_RADIUS_TOKENS: Record<ThemeRadius, { btn: string; card: string }> = {
  none: { btn: "0px", card: "0px" },
  small: { btn: "6px", card: "6px" },
  medium: { btn: "12px", card: "12px" },
  large: { btn: "80px", card: "1rem" },
};

function buildLimeHeaderContext(bp: StoreBlueprint) {
  const h = bp.visualOverrides.header;
  const radius = pickEnum<ThemeRadius>(bp.theme.radius, ["none", "small", "medium", "large"], "medium");
  const layout = pickEnum<HeaderLayout>(bp.theme.headerLayout, ["layout-1", "layout-2", "layout-3"], "layout-1");
  const home = h.home ?? LIME_HEADER_DEFAULTS.home;
  const other = h.otherPages ?? LIME_HEADER_DEFAULTS.otherPages;
  const brandLogo = sanitizeUrl(bp.brand.logoUrl, "");
  const logoOf = (scope: HeaderScopeStyle) => ({
    url: sanitizeUrl(scope.logo?.url, "") || brandLogo,
    hoverUrl: sanitizeUrl(scope.logo?.hoverUrl, ""),
  });
  const logoSize = h.logoSize ?? LIME_HEADER_DEFAULTS.logoSize;
  return {
    layout,
    radius,
    radiusTokens: LIME_RADIUS_TOKENS[radius],
    filled: h.filled === true,
    gradient: { home: home.gradientEnabled === true, otherPages: other.gradientEnabled === true },
    logo: { home: logoOf(home), otherPages: logoOf(other) },
    logoAttrSize: {
      width: Math.round(clampNumber(logoSize.widthPx, 0, 2000, 0)),
      height: Math.round(clampNumber(logoSize.heightPx, 0, 2000, 0)),
    },
    homeVars: limeHeaderVars(home, true),
    otherPagesVars: limeHeaderVars(other, false),
    logoSizeVars: limeLogoSizeVars(bp),
    overlineVars: limeOverlineVars(bp),
  };
}
