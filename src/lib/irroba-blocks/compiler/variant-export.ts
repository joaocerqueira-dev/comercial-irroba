// Exportação das variantes de seção que não existem no LIME: cada uma vira um bloco de
// Conteúdo HTML (CSS escopado no id) que substitui o módulo nativo correspondente.
import { compileRichHtmlBlock } from "../rich-html";
import {
  VARIANT_NATIVE_MODULE,
  VARIANT_SECTION_LABELS,
  SECTION_VARIANTS,
  resolveVariant,
  showcaseVariantFits,
  type VariantSection,
} from "@/lib/layout-patterns";
import type { HtmlBlockExport, StoreBlueprint } from "@/lib/types/blueprint";
import { getHeroSlidesToRender } from "./sections/hero";
import { renderHeroVariantBlock, renderSecondarySplit, renderSlimBoxed } from "./sections/variants/banners";
import {
  renderShowcaseVariant,
  renderTarjaVariant,
  renderTestimonialsVariant,
} from "./sections/variants/lists";

export interface VariantExport {
  htmlBlocks: HtmlBlockExport[];
  /** Seções cujo módulo nativo deixa de ser usado (o bloco HTML entra no lugar). */
  replaced: Set<VariantSection>;
}

function block(
  key: VariantSection,
  id: string,
  name: string,
  rawHtml: string,
  extraNote = ""
): HtmlBlockExport {
  return {
    id,
    name,
    moduleTitle: `Conteúdo HTML · ${name}`,
    recommendedWidth: "Largura Total",
    placementNote: `Substitui o módulo nativo "${VARIANT_NATIVE_MODULE[key]}" na home: não cadastre esse módulo, cole este bloco no mesmo lugar em Mostrar códigos (</>) do SunEditor.${extraNote ? ` ${extraNote}` : ""}`,
    html: `<div id="${id}">${compileRichHtmlBlock(rawHtml, id)}</div>`,
  };
}

function label(bp: StoreBlueprint, key: VariantSection): string {
  const variant = resolveVariant(bp, key);
  const info = (SECTION_VARIANTS[key] as Record<string, { label: string }>)[variant];
  return `${VARIANT_SECTION_LABELS[key]} (${info?.label ?? variant})`;
}

export function buildVariantExport(bp: StoreBlueprint): VariantExport {
  const htmlBlocks: HtmlBlockExport[] = [];
  const replaced = new Set<VariantSection>();

  const hero = resolveVariant(bp, "hero");
  if (hero !== "classic") {
    const [first] = getHeroSlidesToRender(bp);
    if (first) {
      const extra = getHeroSlidesToRender(bp).length > 1 ? "Só o 1º slide entra no bloco: o Conteúdo HTML não tem carrossel." : "";
      htmlBlocks.push(block("hero", "irb-variant-hero", label(bp, "hero"), renderHeroVariantBlock(bp, first, hero), extra));
      replaced.add("hero");
    }
  }

  const tarja = resolveVariant(bp, "tarja");
  if (tarja !== "classic") {
    const html = renderTarjaVariant(bp, tarja);
    if (html) {
      htmlBlocks.push(block("tarja", "irb-variant-tarja", label(bp, "tarja"), html));
      replaced.add("tarja");
    }
  }

  if (bp.sections.slimBanner?.enabled !== false && resolveVariant(bp, "slimBanner") === "boxed") {
    htmlBlocks.push(block("slimBanner", "irb-variant-slim", label(bp, "slimBanner"), renderSlimBoxed(bp)));
    replaced.add("slimBanner");
  }

  const showcase = resolveVariant(bp, "showcase");
  if (showcase !== "classic") {
    const visible = bp.products.filter((p) => p.visible !== false);
    const byId = new Map(visible.map((p) => [p.id, p]));
    bp.sections.showcases.forEach((sc, idx) => {
      const items = sc.productIds.map((id) => byId.get(id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
      const list = items.length > 0 ? items : visible.slice(0, 8);
      if (!showcaseVariantFits(showcase, list.length)) return;
      const html = renderShowcaseVariant(bp, sc, list, idx, showcase);
      if (!html) return;
      htmlBlocks.push(
        block(
          "showcase",
          `irb-variant-showcase-${idx + 1}`,
          `${label(bp, "showcase")} · ${sc.title}`,
          html,
          "Atenção: os produtos deste bloco são fixos (preço e estoque não atualizam sozinhos). Para vitrine dinâmica, use a Lista de Produtos nativa em grade."
        )
      );
      replaced.add("showcase");
    });
  }

  const secondary = resolveVariant(bp, "secondaryBanner");
  if (secondary === "split") {
    const html = renderSecondarySplit(bp);
    if (html) {
      htmlBlocks.push(block("secondaryBanner", "irb-variant-secondary", label(bp, "secondaryBanner"), html));
      replaced.add("secondaryBanner");
    }
  }

  const testimonials = resolveVariant(bp, "testimonials");
  if (testimonials !== "classic") {
    const html = renderTestimonialsVariant(bp, testimonials);
    if (html) {
      htmlBlocks.push(block("testimonials", "irb-variant-testimonials", label(bp, "testimonials"), html));
      replaced.add("testimonials");
    }
  }

  return { htmlBlocks, replaced };
}
