// Variantes dos banners: principal (dividido / no container), secundário (dividido) e slim (em caixa).
import { escapeAttr, escapeHtml, sanitizeCssColor, sanitizeUrl } from "../../../sanitize";
import { DEFAULT_COPY, PALETTE, type SectionVariant } from "@/lib/layout-patterns";
import type { StoreBlueprint } from "@/lib/types/blueprint";
import { btnCss, textFontCss, titleFontCss, variantPalette, type VariantPalette } from "./shared";

type HeroSlide = StoreBlueprint["sections"]["heroSlides"][number];
export type HeroVariant = Exclude<SectionVariant<"hero">, "classic">;

export function heroVariantStyle(variant: HeroVariant, p: VariantPalette): string {
  if (variant === "split") {
    return `<style>
.irb-v-hero-split{display:grid;grid-template-columns:1.15fr 1fr;align-items:stretch;background:var(--neutral-background, ${p.neutral});color:var(--neutral-foreground, ${p.neutralFg});min-height:460px}
.irb-v-hero-split__media{position:relative;min-height:320px;overflow:hidden}
.irb-v-hero-split__media img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.irb-v-hero-split__content{display:flex;flex-direction:column;justify-content:center;gap:16px;padding:48px clamp(24px,5vw,72px);${textFontCss(p)}}
.irb-v-hero-split__tag{font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;opacity:.7}
.irb-v-hero-split__title{margin:0;font-size:clamp(30px,4vw,52px);line-height:1.08;${titleFontCss(p)}}
.irb-v-hero-split__text{margin:0;font-size:16px;line-height:1.6;opacity:.85;max-width:46ch}
.irb-v-hero-split__cta{${btnCss(p)};align-self:flex-start}
.irb-v-hero-art{display:block;width:100%}
.irb-v-hero-art img{width:100%;height:auto;display:block}
@media (max-width:768px){.irb-v-hero-split{grid-template-columns:1fr;min-height:0}.irb-v-hero-split__media{min-height:260px}.irb-v-hero-split__content{padding:28px 20px}}
</style>`;
  }
  return `<style>
.irb-v-hero-contained{max-width:var(--container-max-width, 1280px);margin:24px auto;padding:0 20px;box-sizing:border-box}
.irb-v-hero-contained__box{position:relative;border-radius:${p.radius};overflow:hidden;min-height:440px;display:flex;align-items:flex-end}
.irb-v-hero-contained__box img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.irb-v-hero-contained__shade{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.62) 0%,rgba(0,0,0,.08) 60%)}
.irb-v-hero-contained__content{position:relative;padding:clamp(24px,4vw,56px);color:#fff;max-width:640px;display:flex;flex-direction:column;gap:14px;${textFontCss(p)}}
.irb-v-hero-contained__title{margin:0;font-size:clamp(28px,4vw,48px);line-height:1.1;${titleFontCss(p)}}
.irb-v-hero-contained__text{margin:0;font-size:16px;line-height:1.55;opacity:.92}
.irb-v-hero-contained__cta{${btnCss(p)};align-self:flex-start}
.irb-v-hero-art{display:block;width:100%}
.irb-v-hero-art img{width:100%;height:auto;display:block;border-radius:${p.radius}}
@media (max-width:768px){.irb-v-hero-contained{margin:12px auto;padding:0 12px}.irb-v-hero-contained__box{min-height:340px}}
</style>`;
}

/** Miolo de um slide na variante; slide "artwork" (arte com texto embutido) só mostra a imagem. */
export function renderHeroSlideInner(
  bp: StoreBlueprint,
  slide: HeroSlide,
  idx: number,
  variant: HeroVariant
): string {
  const img = escapeAttr(sanitizeUrl(slide.imageUrl, ""));
  const href = escapeAttr(sanitizeUrl(slide.ctaHref, "#vitrines"));
  const alt = escapeAttr(slide.headline);
  const heading = idx === 0 ? "h1" : "h2";
  if (slide.mode === "artwork") {
    const art = `<a class="irb-v-hero-art" href="${href}"><img src="${img}" alt="${alt}" /></a>`;
    return variant === "contained" ? `<div class="irb-v-hero-contained">${art}</div>` : art;
  }
  if (variant === "split") {
    return `<div class="irb-v-hero-split">
  <div class="irb-v-hero-split__media"><img src="${img}" alt="${alt}" /></div>
  <div class="irb-v-hero-split__content">
    <span class="irb-v-hero-split__tag">${escapeHtml(bp.brand.niche)}</span>
    <${heading} class="irb-v-hero-split__title">${escapeHtml(slide.headline)}</${heading}>
    <p class="irb-v-hero-split__text">${escapeHtml(slide.subheadline)}</p>
    <a class="irb-v-hero-split__cta" href="${href}">${escapeHtml(slide.ctaText)}</a>
  </div>
</div>`;
  }
  return `<div class="irb-v-hero-contained">
  <div class="irb-v-hero-contained__box">
    <img src="${img}" alt="${alt}" />
    <div class="irb-v-hero-contained__shade"></div>
    <div class="irb-v-hero-contained__content">
      <${heading} class="irb-v-hero-contained__title">${escapeHtml(slide.headline)}</${heading}>
      <p class="irb-v-hero-contained__text">${escapeHtml(slide.subheadline)}</p>
      <a class="irb-v-hero-contained__cta" href="${href}">${escapeHtml(slide.ctaText)}</a>
    </div>
  </div>
</div>`;
}

/** Bloco para Conteúdo HTML: só o 1º slide (o LIME não roda o carrossel do preview). */
export function renderHeroVariantBlock(bp: StoreBlueprint, slide: HeroSlide, variant: HeroVariant): string {
  return `${heroVariantStyle(variant, variantPalette(bp))}\n${renderHeroSlideInner(bp, slide, 0, variant)}`;
}

/** Banner secundário dividido: metade imagem, metade texto. */
export function renderSecondarySplit(bp: StoreBlueprint): string {
  const sb = bp.sections.secondaryBanner;
  if (!sb?.enabled || !sb.imageUrl) return "";
  const p = variantPalette(bp);
  const bg = sanitizeCssColor(sb.backgroundColor, p.secondary);
  const fg = sanitizeCssColor(sb.textColor, p.secondaryFg);
  const fit = sb.objectFit ?? "cover";
  return `<style>
.irb-v-sec-split{max-width:var(--container-max-width, 1280px);margin:28px auto;padding:0 20px;box-sizing:border-box}
.irb-v-sec-split__box{display:grid;grid-template-columns:1fr 1fr;border-radius:${p.radius};overflow:hidden;background:${bg};color:${fg};min-height:380px}
.irb-v-sec-split__media{position:relative;min-height:280px}
.irb-v-sec-split__media img{position:absolute;inset:0;width:100%;height:100%;object-fit:${fit};display:block}
.irb-v-sec-split__content{display:flex;flex-direction:column;justify-content:center;gap:14px;padding:clamp(28px,4vw,64px);${textFontCss(p)}}
.irb-v-sec-split__kicker{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;opacity:.75}
.irb-v-sec-split__title{margin:0;font-size:clamp(24px,3vw,38px);line-height:1.15;${titleFontCss(p)}}
.irb-v-sec-split__text{margin:0;font-size:15px;line-height:1.6;opacity:.9}
.irb-v-sec-split__cta{${btnCss(p)};align-self:flex-start}
@media (max-width:768px){.irb-v-sec-split__box{grid-template-columns:1fr}}
</style>
<div class="irb-v-sec-split"><div class="irb-v-sec-split__box">
  <div class="irb-v-sec-split__media"><img src="${escapeAttr(sanitizeUrl(sb.imageUrl, ""))}" alt="${escapeAttr(sb.headline)}" /></div>
  <div class="irb-v-sec-split__content">
    <span class="irb-v-sec-split__kicker">Campanha Especial</span>
    <h2 class="irb-v-sec-split__title">${escapeHtml(sb.headline)}</h2>
    <p class="irb-v-sec-split__text">${escapeHtml(sb.subheadline)}</p>
    <a class="irb-v-sec-split__cta" href="#vitrines">${escapeHtml(sb.ctaText)}</a>
  </div>
</div></div>`;
}

/** Banner slim em caixa: dentro do container, com os cantos do tema. */
export function renderSlimBoxed(bp: StoreBlueprint): string {
  const slim = bp.sections.slimBanner;
  const p = variantPalette(bp);
  const bg = sanitizeCssColor(slim?.backgroundColor ?? bp.theme.secondaryBackground, PALETTE.ink);
  const fg = sanitizeCssColor(slim?.textColor ?? bp.theme.secondaryForeground, PALETTE.white);
  const style = `<style>
.irb-v-slim-boxed{max-width:var(--container-max-width, 1280px);margin:20px auto;padding:0 20px;box-sizing:border-box}
.irb-v-slim-boxed__box{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding:22px clamp(20px,3vw,40px);border-radius:${p.radius};background:${bg};color:${fg};${textFontCss(p)}}
.irb-v-slim-boxed__lead{display:flex;flex-wrap:wrap;align-items:center;gap:14px}
.irb-v-slim-boxed__badge{background:var(--btn-primary-background, ${p.btn});color:var(--btn-primary-color, ${p.btnFg});font-size:11px;font-weight:800;letter-spacing:.08em;padding:6px 12px;border-radius:999px}
.irb-v-slim-boxed__title{font-size:18px;font-weight:700;${titleFontCss(p)}}
.irb-v-slim-boxed__cta{display:inline-block;padding:10px 22px;border:1px solid ${fg};color:${fg};text-decoration:none;font-size:13px;font-weight:700;border-radius:999px}
.irb-v-slim-boxed__img{display:block;border-radius:${p.radius};overflow:hidden}
.irb-v-slim-boxed__img img{width:100%;height:auto;display:block}
</style>`;
  if (slim?.mode === "image" && slim.imageUrl) {
    return `${style}
<div class="irb-v-slim-boxed"><a class="irb-v-slim-boxed__img" href="#vitrines"><img src="${escapeAttr(sanitizeUrl(slim.imageUrl, ""))}" alt="${escapeAttr(slim.headline)}" /></a></div>`;
  }
  return `${style}
<div class="irb-v-slim-boxed"><div class="irb-v-slim-boxed__box">
  <div class="irb-v-slim-boxed__lead">
    <span class="irb-v-slim-boxed__badge">${escapeHtml(slim?.badgeText || DEFAULT_COPY.slimBadge)}</span>
    <span class="irb-v-slim-boxed__title">${escapeHtml(slim?.headline || bp.sections.announcementText)}</span>
  </div>
  <a class="irb-v-slim-boxed__cta" href="#vitrines">${escapeHtml(slim?.ctaText || "Aproveitar")}</a>
</div></div>`;
}
