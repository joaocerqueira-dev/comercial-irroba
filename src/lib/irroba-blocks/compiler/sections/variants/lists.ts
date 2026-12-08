// Variantes das listas: vitrines (carrossel / destaque), tarja (cards / compacta)
// e depoimentos (carrossel / citação). Carrosséis só com CSS (scroll-snap), sem JS.
import { getBenefitSvgIcon } from "../../../icons";
import { escapeAttr, escapeHtml, formatBrl, sanitizeCssColor, sanitizeUrl } from "../../../sanitize";
import { DEFAULT_COPY, type SectionVariant } from "@/lib/layout-patterns";
import type { StoreBlueprint } from "@/lib/types/blueprint";
import { btnCss, textFontCss, titleFontCss, variantPalette, type VariantPalette } from "./shared";

type Product = StoreBlueprint["products"][number];
type Showcase = StoreBlueprint["sections"]["showcases"][number];
export type ShowcaseVariant = Exclude<SectionVariant<"showcase">, "classic">;

function cardStyle(p: VariantPalette): string {
  return `
.irb-v-card{display:flex;flex-direction:column;background:var(--body-background, ${p.body});color:var(--body-foreground, ${p.bodyFg});border:1px solid ${p.border};border-radius:${p.radius};overflow:hidden;${textFontCss(p)}}
.irb-v-card__media{position:relative;aspect-ratio:1/1;background:#fff;cursor:pointer}
.irb-v-card__media img{width:100%;height:100%;object-fit:contain;display:block}
.irb-v-card__badge{position:absolute;top:10px;left:10px;background:var(--primary-background, ${p.primary});color:var(--primary-foreground, ${p.primaryFg});font-size:11px;font-weight:800;padding:4px 8px;border-radius:999px}
.irb-v-card__info{display:flex;flex-direction:column;gap:6px;padding:14px 16px 16px;flex:1}
.irb-v-card__title{margin:0;font-size:14px;font-weight:600;line-height:1.35;cursor:pointer}
.irb-v-card__old{font-size:12px;color:${p.muted};text-decoration:line-through}
.irb-v-card__price{font-size:18px;font-weight:800}
.irb-v-card__inst{font-size:12px;color:${p.muted}}
.irb-v-card__btn{${btnCss(p)};margin-top:auto;text-align:center;border:0;cursor:pointer;padding:11px 16px}`;
}

function cardMarkup(product: Product, buyText: string): string {
  const off =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : 0;
  const id = escapeAttr(product.id);
  return `<article class="irb-v-card" data-product-id="${id}">
  <div class="irb-v-card__media" data-open-pdp="${id}">${off > 0 ? `<span class="irb-v-card__badge">-${off}%</span>` : ""}<img src="${escapeAttr(sanitizeUrl(product.imageUrl, ""))}" alt="${escapeAttr(product.title)}" loading="lazy" referrerpolicy="no-referrer" /></div>
  <div class="irb-v-card__info">
    <h3 class="irb-v-card__title" data-open-pdp="${id}">${escapeHtml(product.title)}</h3>
    ${off > 0 ? `<span class="irb-v-card__old">${formatBrl(product.compareAtPrice!)}</span>` : ""}
    <span class="irb-v-card__price">${formatBrl(product.price)}</span>
    ${product.installmentsText ? `<span class="irb-v-card__inst">${escapeHtml(product.installmentsText)}</span>` : ""}
    <button type="button" class="irb-v-card__btn" data-add-cart="${id}">${escapeHtml(buyText)}</button>
  </div>
</article>`;
}

function listHeader(title: string, subtitle: string | undefined, p: VariantPalette, cls: string): string {
  return `<div class="${cls}__head"><h2 class="${cls}__title" style="${titleFontCss(p)}">${escapeHtml(title)}</h2>${
    subtitle ? `<p class="${cls}__sub">${escapeHtml(subtitle)}</p>` : ""
  }</div>`;
}

export function renderShowcaseVariant(
  bp: StoreBlueprint,
  showcase: Showcase,
  items: Product[],
  index: number,
  variant: ShowcaseVariant
): string {
  if (items.length === 0) return "";
  const p = variantPalette(bp);
  const buy = bp.visualOverrides.pageProduct.buyButtonText;
  const head = `
.irb-v-sc{max-width:var(--container-max-width, 1280px);margin:36px auto;padding:0 20px;box-sizing:border-box}
.irb-v-sc__head{text-align:center;margin-bottom:22px}
.irb-v-sc__title{margin:0;font-size:clamp(22px,2.6vw,32px)}
.irb-v-sc__sub{margin:6px 0 0;color:${p.muted};font-size:14px}`;

  if (variant === "carousel") {
    return `<style>${cardStyle(p)}${head}
.irb-v-sc-carousel__track{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 3*18px)/4);gap:18px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:12px;scrollbar-width:thin}
.irb-v-sc-carousel__track>*{scroll-snap-align:start}
@media (max-width:1024px){.irb-v-sc-carousel__track{grid-auto-columns:calc((100% - 2*18px)/3)}}
@media (max-width:640px){.irb-v-sc-carousel__track{grid-auto-columns:72%}}
</style>
<section class="irb-v-sc irb-v-sc-carousel" id="showcase-${index + 1}">
  ${listHeader(showcase.title, showcase.subtitle, p, "irb-v-sc")}
  <div class="irb-v-sc-carousel__track">${items.map((it) => cardMarkup(it, buy)).join("\n")}</div>
</section>`;
  }

  const [hero, ...rest] = items;
  return `<style>${cardStyle(p)}${head}
.irb-v-sc-featured__grid{display:grid;grid-template-columns:1.1fr 1fr;gap:18px}
.irb-v-sc-featured__hero .irb-v-card{height:100%}
.irb-v-sc-featured__hero .irb-v-card__media{aspect-ratio:auto;flex:1;min-height:320px}
.irb-v-sc-featured__hero .irb-v-card__title{font-size:20px}
.irb-v-sc-featured__hero .irb-v-card__price{font-size:24px}
.irb-v-sc-featured__rest{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
@media (max-width:900px){.irb-v-sc-featured__grid{grid-template-columns:1fr}}
</style>
<section class="irb-v-sc irb-v-sc-featured" id="showcase-${index + 1}">
  ${listHeader(showcase.title, showcase.subtitle, p, "irb-v-sc")}
  <div class="irb-v-sc-featured__grid">
    <div class="irb-v-sc-featured__hero">${cardMarkup(hero, buy)}</div>
    <div class="irb-v-sc-featured__rest">${rest.slice(0, 4).map((it) => cardMarkup(it, buy)).join("\n")}</div>
  </div>
</section>`;
}

export type TarjaVariant = Exclude<SectionVariant<"tarja">, "classic">;

export function renderTarjaVariant(bp: StoreBlueprint, variant: TarjaVariant): string {
  const p = variantPalette(bp);
  const cfg = bp.sections.benefitsBanner;
  const bg = sanitizeCssColor(cfg?.backgroundColor ?? bp.theme.neutralBackground, p.neutral);
  const fg = sanitizeCssColor(cfg?.textColor ?? bp.theme.neutralForeground, p.neutralFg);
  const benefits = bp.sections.benefits.slice(0, 4);
  if (benefits.length === 0) return "";

  if (variant === "compact") {
    return `<style>
.irb-v-tarja-compact{background:${bg};color:${fg};${textFontCss(p)}}
.irb-v-tarja-compact__row{max-width:var(--container-max-width, 1280px);margin:0 auto;padding:10px 20px;display:flex;flex-wrap:wrap;justify-content:center;gap:8px 36px;box-sizing:border-box}
.irb-v-tarja-compact__item{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;white-space:nowrap}
.irb-v-tarja-compact__item svg{width:18px;height:18px;flex-shrink:0}
</style>
<div class="irb-v-tarja-compact"><div class="irb-v-tarja-compact__row">${benefits
      .map(
        (b) =>
          `<span class="irb-v-tarja-compact__item">${getBenefitSvgIcon(b.icon)}${escapeHtml(b.title)}</span>`
      )
      .join("")}</div></div>`;
  }

  return `<style>
.irb-v-tarja-cards{background:${bg};padding:28px 0}
.irb-v-tarja-cards__grid{max-width:var(--container-max-width, 1280px);margin:0 auto;padding:0 20px;display:grid;grid-template-columns:repeat(${benefits.length},minmax(0,1fr));gap:16px;box-sizing:border-box}
.irb-v-tarja-cards__card{display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;padding:24px 18px;background:var(--body-background, ${p.body});color:var(--body-foreground, ${p.bodyFg});border-radius:${p.radius};box-shadow:0 6px 18px rgba(0,0,0,.06);${textFontCss(p)}}
.irb-v-tarja-cards__icon{width:52px;height:52px;border-radius:50%;background:var(--primary-background, ${p.primary});color:var(--primary-foreground, ${p.primaryFg});display:flex;align-items:center;justify-content:center}
.irb-v-tarja-cards__title{font-size:15px;font-weight:700}
.irb-v-tarja-cards__sub{font-size:13px;color:${p.muted};line-height:1.4}
@media (max-width:900px){.irb-v-tarja-cards__grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
<div class="irb-v-tarja-cards"><div class="irb-v-tarja-cards__grid">${benefits
    .map(
      (b) => `<div class="irb-v-tarja-cards__card"><span class="irb-v-tarja-cards__icon">${getBenefitSvgIcon(b.icon)}</span><span class="irb-v-tarja-cards__title">${escapeHtml(b.title)}</span><span class="irb-v-tarja-cards__sub">${escapeHtml(b.subtitle)}</span></div>`
    )
    .join("")}</div></div>`;
}

export type TestimonialsVariant = Exclude<SectionVariant<"testimonials">, "classic">;

export function renderTestimonialsVariant(bp: StoreBlueprint, variant: TestimonialsVariant): string {
  const p = variantPalette(bp);
  const list = bp.sections.testimonials;
  if (list.length === 0) return "";
  const title = escapeHtml(bp.sections.testimonialsTitle || DEFAULT_COPY.testimonialsTitle);
  const subtitle = escapeHtml(
    bp.sections.testimonialsIllustrative ? DEFAULT_COPY.testimonialsIllustrativeNotice : DEFAULT_COPY.testimonialsSubtitle
  );
  const stars = (n: number) => "★".repeat(Math.max(0, Math.min(5, Math.round(n))));

  if (variant === "quote") {
    const [main, ...others] = list;
    return `<style>
.irb-v-rev-quote{background:var(--neutral-background, ${p.neutral});color:var(--neutral-foreground, ${p.neutralFg});padding:64px 20px;text-align:center;${textFontCss(p)}}
.irb-v-rev-quote__inner{max-width:820px;margin:0 auto;display:flex;flex-direction:column;align-items:center;gap:18px}
.irb-v-rev-quote__kicker{font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;opacity:.7}
.irb-v-rev-quote__mark{font-size:72px;line-height:.6;opacity:.25;${titleFontCss(p)}}
.irb-v-rev-quote__text{margin:0;font-size:clamp(20px,2.6vw,30px);line-height:1.4;${titleFontCss(p)}}
.irb-v-rev-quote__stars{color:#f5a623;letter-spacing:2px}
.irb-v-rev-quote__author{font-weight:700}
.irb-v-rev-quote__others{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 24px;font-size:13px;opacity:.8}
.irb-v-rev-quote__note{font-size:12px;opacity:.65}
</style>
<section class="irb-v-rev-quote"><div class="irb-v-rev-quote__inner">
  <span class="irb-v-rev-quote__kicker">${title}</span>
  <span class="irb-v-rev-quote__mark" aria-hidden="true">“</span>
  <p class="irb-v-rev-quote__text">${escapeHtml(main.comment)}</p>
  <span class="irb-v-rev-quote__stars">${stars(main.rating)}</span>
  <span class="irb-v-rev-quote__author">${escapeHtml(main.author)}</span>
  ${others.length > 0 ? `<div class="irb-v-rev-quote__others">${others.map((t) => `<span>${stars(t.rating)} ${escapeHtml(t.author)}</span>`).join("")}</div>` : ""}
  <span class="irb-v-rev-quote__note">${subtitle}</span>
</div></section>`;
  }

  return `<style>
.irb-v-rev-carousel{max-width:var(--container-max-width, 1280px);margin:40px auto;padding:0 20px;box-sizing:border-box;${textFontCss(p)}}
.irb-v-rev-carousel__head{text-align:center;margin-bottom:22px}
.irb-v-rev-carousel__title{margin:0;font-size:clamp(22px,2.6vw,32px);${titleFontCss(p)}}
.irb-v-rev-carousel__sub{margin:6px 0 0;color:${p.muted};font-size:14px}
.irb-v-rev-carousel__track{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 2*18px)/2.4);gap:18px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:12px}
.irb-v-rev-carousel__card{scroll-snap-align:start;background:var(--neutral-background, ${p.neutral});color:var(--neutral-foreground, ${p.neutralFg});border-radius:${p.radius};padding:26px;display:flex;flex-direction:column;gap:12px}
.irb-v-rev-carousel__stars{color:#f5a623;letter-spacing:2px}
.irb-v-rev-carousel__text{margin:0;font-size:15px;line-height:1.6}
.irb-v-rev-carousel__author{font-weight:700;font-size:14px}
@media (max-width:640px){.irb-v-rev-carousel__track{grid-auto-columns:85%}}
</style>
<section class="irb-v-rev-carousel">
  <div class="irb-v-rev-carousel__head"><h2 class="irb-v-rev-carousel__title">${title}</h2><p class="irb-v-rev-carousel__sub">${subtitle}</p></div>
  <div class="irb-v-rev-carousel__track">${list
    .map(
      (t) => `<div class="irb-v-rev-carousel__card"><span class="irb-v-rev-carousel__stars">${stars(t.rating)}</span><p class="irb-v-rev-carousel__text">“${escapeHtml(t.comment)}”</p><span class="irb-v-rev-carousel__author">${escapeHtml(t.author)}</span></div>`
    )
    .join("")}</div>
</section>`;
}
