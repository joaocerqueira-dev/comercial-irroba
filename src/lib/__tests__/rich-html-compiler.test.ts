import { describe, expect, it } from "vitest";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { compileIrrobaExport, compileStorefrontDocument } from "@/lib/irroba-blocks/compiler";
import {
  CUSTOM_SECTION_MODULE_LABELS,
  DEFAULT_SECTION_LAYOUT,
  type StoreBlueprint,
} from "@/lib/types/blueprint";
import { makeSampleExtracted } from "./fixtures";

function withHtmlSection(html: string, id = "custom-html-t1"): StoreBlueprint {
  const bp = buildHeuristicBlueprint(makeSampleExtracted());
  bp.sections.customSections = [{ id, kind: "html", title: "Teste", width: "container", html }];
  bp.sections.layout = [
    ...DEFAULT_SECTION_LAYOUT.map((s) => ({ ...s })),
    { id, label: "Teste", irrobaModule: CUSTOM_SECTION_MODULE_LABELS.html, enabled: true, isCustom: true, customKind: "html" },
  ];
  return bp;
}

const ANIMATED = `<style>.a{color:red}</style><div class="a">x</div><script>root.dataset.ok="1"</script>`;

describe("seção HTML rica no compilador e na exportação", () => {
  it("prévia escopa o CSS e envolve o script", () => {
    const doc = compileStorefrontDocument(withHtmlSection(ANIMATED));
    expect(doc).toContain('<section class="htmlContent" id="custom-html-t1"');
    expect(doc).toContain("#custom-html-t1 .a");
    expect(doc).toContain("(function(root){try{");
  });

  it("exportação leva o mesmo HTML dentro de um wrapper com o id da seção", () => {
    const block = compileIrrobaExport(withHtmlSection(ANIMATED)).htmlBlocks.find((b) => b.id === "custom-html-t1");
    expect(block?.html.startsWith('<div id="custom-html-t1">')).toBe(true);
    expect(block?.html).toContain("#custom-html-t1 .a");
    expect(block?.html).toContain("(function(root){try{");
  });

  it("seção antiga sem style/script continua igual", () => {
    const doc = compileStorefrontDocument(withHtmlSection("<p>oi</p>"));
    expect(doc).toMatch(/id="custom-html-t1"[^>]*>\s*<div class="container"><p>oi<\/p><\/div>/);
  });
});

describe("Banner Versão 2 adicionado como seção", () => {
  it("banner personalizado e padrão têm alvos distintos para o inspetor", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const id = "custom-banner-t1";
    bp.sections.customSections = [
      {
        id,
        kind: "banner",
        title: "Campanha",
        mode: "editorial",
        imageUrl: "",
        headline: "Nova",
        subheadline: "",
        ctaText: "Ver",
        ctaHref: "#vitrines",
      },
    ];
    bp.sections.layout = [
      ...DEFAULT_SECTION_LAYOUT.map((s) => ({ ...s })),
      {
        id,
        label: "Campanha",
        irrobaModule: CUSTOM_SECTION_MODULE_LABELS.banner,
        enabled: true,
        isCustom: true,
        customKind: "banner",
      },
    ];
    bp.sections.secondaryBanner = {
      ...bp.sections.secondaryBanner!,
      mode: "editorial",
      enabled: true,
      imageUrl: "https://loja.exemplo.com.br/b.jpg",
    };
    const doc = compileStorefrontDocument(bp);
    expect(doc).toMatch(
      /class="secondaryBannerSection" id="custom-banner-t1"[^>]*data-irb-custom-section="custom-banner-t1"/
    );
    expect(doc).toContain('class="secondaryBannerSection" data-irb-section="secondaryBanner"');
  });
});
