// Seções de Conteúdo HTML animadas que toda proposta gerada já traz (Studio + exportação).
// Cores e fontes usam as variáveis do LIME (o tema da IA e o da Irroba real sobrescrevem),
// com a cor do blueprint como fallback. Textos da loja sempre escapados.
// Não reexportado em ./index: importa sanitize, que depende deste pacote.
import { escapeAttr, escapeHtml, sanitizeCssColor, sanitizeUrl } from "@/lib/irroba-blocks/sanitize";
import type { CustomSection, StoreBlueprint } from "@/lib/types/blueprint";

export const ANIMATED_MARQUEE_ID = "custom-html-marquee";
export const ANIMATED_REVEAL_ID = "custom-html-reveal";

function marqueePreset(bp: StoreBlueprint): CustomSection {
  const bg = sanitizeCssColor(bp.theme.primaryBackground, "#111111");
  const fg = sanitizeCssColor(bp.theme.primaryForeground, "#FFFFFF");
  const phrases = [...bp.sections.benefits.map((b) => b.title), bp.brand.name].filter((t) => t?.trim());
  const items = phrases.map((t) => `<span class="irb-mq__item">${escapeHtml(t)}</span>`).join("");
  return {
    id: ANIMATED_MARQUEE_ID,
    kind: "html",
    title: "Faixa em Movimento",
    width: "full",
    html: `<style>
.irb-mq{overflow:hidden;background:var(--primary-background, ${bg});color:var(--primary-foreground, ${fg});padding:14px 0}
.irb-mq__track{display:flex;width:max-content;animation:irb-mq 28s linear infinite}
.irb-mq:hover .irb-mq__track{animation-play-state:paused}
.irb-mq__item{display:inline-flex;align-items:center;gap:28px;padding-right:28px;font-family:var(--title-font-family, inherit);font-size:14px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;white-space:nowrap}
.irb-mq__item::after{content:"✦";opacity:.6}
@keyframes irb-mq{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@media (prefers-reduced-motion: reduce){.irb-mq__track{animation:none;flex-wrap:wrap;width:auto;justify-content:center}}
</style>
<div class="irb-mq" aria-label="${escapeAttr(phrases.join(" · "))}"><div class="irb-mq__track">${items}${items}</div></div>`,
  };
}

function revealPreset(bp: StoreBlueprint): CustomSection {
  const img = sanitizeUrl(bp.sections.lookbook?.mainImageUrl || bp.products[0]?.imageUrl, "");
  const bg = sanitizeCssColor(bp.theme.neutralBackground, "#F5F5F5");
  const fg = sanitizeCssColor(bp.theme.neutralForeground, "#111111");
  const btnBg = sanitizeCssColor(bp.theme.btnPrimaryBackground, "#111111");
  const btnFg = sanitizeCssColor(bp.theme.btnPrimaryColor, "#FFFFFF");
  const about =
    bp.footer.aboutText?.trim() || "Curadoria pensada nos mínimos detalhes, com qualidade e entrega para todo o Brasil.";
  const media = img
    ? `<div class="irb-rv__media irb-reveal"><img src="${escapeAttr(img)}" alt="${escapeAttr(bp.brand.name)}" loading="lazy" /></div>`
    : "";
  return {
    id: ANIMATED_REVEAL_ID,
    kind: "html",
    title: "Editorial Animado",
    width: "full",
    html: `<style>
.irb-rv{background:var(--neutral-background, ${bg});color:var(--neutral-foreground, ${fg});padding:64px 20px}
.irb-rv__inner{max-width:1280px;margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:40px}
.irb-rv__media{flex:1 1 360px;overflow:hidden;border-radius:12px}
.irb-rv__media img{width:100%;height:440px;object-fit:cover;display:block;transition:transform 1.2s ease}
.irb-rv__media:hover img{transform:scale(1.04)}
.irb-rv__text{flex:1 1 320px}
.irb-rv__eyebrow{font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;opacity:.7}
.irb-rv__title{margin:10px 0 14px;font-family:var(--title-font-family, inherit);font-size:clamp(28px,4vw,44px);line-height:1.1}
.irb-rv__body{margin:0 0 24px;font-size:16px;line-height:1.6;opacity:.85}
.irb-rv__cta{display:inline-block;padding:12px 26px;border-radius:6px;background:var(--btn-primary-background, ${btnBg});color:var(--btn-primary-color, ${btnFg});text-decoration:none;font-weight:700;font-size:13px}
.irb-ready .irb-reveal{opacity:0;transform:translateY(28px);transition:opacity .8s ease,transform .8s ease}
.irb-ready .irb-reveal.is-in{opacity:1;transform:none}
.irb-ready .irb-rv__text.irb-reveal{transition-delay:.15s}
@media (prefers-reduced-motion: reduce){.irb-ready .irb-reveal{opacity:1;transform:none;transition:none}.irb-rv__media img{transition:none}}
</style>
<div class="irb-rv"><div class="irb-rv__inner">${media}<div class="irb-rv__text irb-reveal">
<span class="irb-rv__eyebrow">Sobre a marca</span>
<h2 class="irb-rv__title">${escapeHtml(bp.brand.name)}</h2>
<p class="irb-rv__body">${escapeHtml(about)}</p>
<a class="irb-rv__cta" href="#vitrines">Ver Coleção</a>
</div></div></div>
<script>
var items = root.querySelectorAll(".irb-reveal");
if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  root.classList.add("irb-ready");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
  }, { threshold: 0.2 });
  items.forEach(function (el) { io.observe(el); });
}
</script>`,
  };
}

/** Faixa em movimento + editorial com revelar ao rolar, com a identidade da loja. */
export function buildAnimatedHtmlPresets(bp: StoreBlueprint): CustomSection[] {
  return [marqueePreset(bp), revealPreset(bp)];
}
