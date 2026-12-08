import { escapeHtml } from "../../sanitize";
import { DEFAULT_COPY, resolveVariant } from "@/lib/layout-patterns";
import { renderTestimonialsVariant } from "./variants/lists";
import type { StoreBlueprint } from "@/lib/types/blueprint";

/** Avaliações de Clientes. */
export function renderTestimonialsSection(bp: StoreBlueprint): string {
  const variant = resolveVariant(bp, "testimonials");
  if (variant !== "classic") {
    const html = renderTestimonialsVariant(bp, variant);
    if (html) return `<div data-irb-section="testimonials">${html}</div>`;
  }
  const testimonialsHtml = bp.sections.testimonials
    .map(
      (t) => `<div class="reviewCard">
  <div class="reviewCard__stars">${"★".repeat(Math.round(t.rating))}</div>
  <p class="reviewCard__text">"${escapeHtml(t.comment)}"</p>
  <div class="reviewCard__author">— ${escapeHtml(t.author)}</div>
</div>`
    )
    .join("\n");

  return `<section class="reviewModule" data-irb-section="testimonials">
        <div class="container">
          <div class="productList__header" style="text-align:center;--productList-title-align:center;">
            <h2 class="productList__title">${escapeHtml(bp.sections.testimonialsTitle || "Quem compra recomenda")}</h2>
            <p class="productList__subtitle">${escapeHtml(
              bp.sections.testimonialsIllustrative
                ? DEFAULT_COPY.testimonialsIllustrativeNotice
                : DEFAULT_COPY.testimonialsSubtitle
            )}</p>
          </div>
          <div class="reviewGrid">${testimonialsHtml}</div>
        </div>
      </section>`;
}
