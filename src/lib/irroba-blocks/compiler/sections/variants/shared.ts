// Base comum dos templates de variante: cores já sanitizadas e o raio do tema.
// Cada template devolve HTML com <style> próprio e classes `irb-v-*`, para funcionar igual
// no preview e colado num bloco de Conteúdo HTML do LIME (onde o CSS do preview não existe).
import { sanitizeCssColor, sanitizeFontName } from "../../../sanitize";
import { PALETTE, STOREFRONT_GRAYS as G } from "@/lib/layout-patterns";
import type { StoreBlueprint } from "@/lib/types/blueprint";
import { RADIUS_MAP } from "../../helpers";

export interface VariantRenderOptions {
  /** Saída para Conteúdo HTML do LIME: sem carrossel JS (só o 1º slide) e sem ganchos do preview. */
  forExport?: boolean;
}

export function variantPalette(bp: StoreBlueprint) {
  return {
    body: sanitizeCssColor(bp.theme.bodyBackground, PALETTE.white),
    bodyFg: sanitizeCssColor(bp.theme.bodyForeground, PALETTE.ink),
    primary: sanitizeCssColor(bp.theme.primaryBackground, PALETTE.ink),
    primaryFg: sanitizeCssColor(bp.theme.primaryForeground, PALETTE.white),
    secondary: sanitizeCssColor(bp.theme.secondaryBackground, PALETTE.footerDark),
    secondaryFg: sanitizeCssColor(bp.theme.secondaryForeground, PALETTE.white),
    neutral: sanitizeCssColor(bp.theme.neutralBackground, PALETTE.neutralSurface),
    neutralFg: sanitizeCssColor(bp.theme.neutralForeground, PALETTE.ink),
    btn: sanitizeCssColor(bp.theme.btnPrimaryBackground, PALETTE.ink),
    btnFg: sanitizeCssColor(bp.theme.btnPrimaryColor, PALETTE.white),
    muted: G.gray600,
    border: G.gray200,
    radius: RADIUS_MAP[bp.theme.radius].css,
    titleFont: sanitizeFontName(bp.theme.headingFont),
    textFont: sanitizeFontName(bp.theme.bodyFont),
  };
}

export type VariantPalette = ReturnType<typeof variantPalette>;

/** Botão no estilo do botão primário do tema (variáveis LIME com fallback do blueprint). */
export function btnCss(p: VariantPalette): string {
  return `display:inline-block;padding:13px 28px;background:var(--btn-primary-background, ${p.btn});color:var(--btn-primary-color, ${p.btnFg});border-radius:var(--btn-radius, ${p.radius});font-weight:700;font-size:14px;text-decoration:none;letter-spacing:.02em`;
}

export function titleFontCss(p: VariantPalette): string {
  return `font-family:var(--title-font-family, '${p.titleFont}', sans-serif)`;
}

export function textFontCss(p: VariantPalette): string {
  return `font-family:var(--text-font-family, '${p.textFont}', sans-serif)`;
}
