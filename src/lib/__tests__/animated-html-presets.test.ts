import { describe, expect, it } from "vitest";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { compileStorefrontDocument } from "@/lib/irroba-blocks/compiler";
import { buildAnimatedHtmlPresets } from "@/lib/layout-patterns/animated-html-presets";
import { StoreBlueprintSchema } from "@/lib/types/blueprint";
import { makeSampleExtracted } from "./fixtures";

const base = () => buildHeuristicBlueprint(makeSampleExtracted());

describe("buildAnimatedHtmlPresets", () => {
  it("gera faixa em movimento e editorial animado como seções html", () => {
    const presets = buildAnimatedHtmlPresets(base());
    expect(presets.map((p) => p.id)).toEqual(["custom-html-marquee", "custom-html-reveal"]);
    expect(presets.map((p) => p.title)).toEqual(["Faixa em Movimento", "Editorial Animado"]);
    for (const p of presets) {
      expect(p.kind).toBe("html");
      if (p.kind !== "html") continue;
      expect(p.width).toBe("full");
      expect(p.html).toContain("<style>");
      expect(p.html).toContain("prefers-reduced-motion");
      expect(p.html).not.toMatch(/<script[^>]*src|<iframe|position\s*:\s*fixed/i);
    }
  });

  it("faixa usa benefícios e a cor primária da loja", () => {
    const bp = base();
    const [marquee] = buildAnimatedHtmlPresets(bp);
    if (marquee.kind !== "html") throw new Error("kind");
    expect(marquee.html).toContain(bp.sections.benefits[0].title);
    expect(marquee.html).toContain(bp.theme.primaryBackground);
    expect(marquee.html).toContain("@keyframes");
  });

  it("editorial usa imagem e nome da marca e anima com IntersectionObserver", () => {
    const bp = base();
    const [, reveal] = buildAnimatedHtmlPresets(bp);
    if (reveal.kind !== "html") throw new Error("kind");
    const img = bp.sections.lookbook?.mainImageUrl || bp.products[0].imageUrl;
    expect(reveal.html).toContain(img);
    expect(reveal.html).toContain(bp.brand.name);
    expect(reveal.html).toMatch(/<script>[\s\S]*IntersectionObserver/);
  });

  it("escapa textos da loja", () => {
    const bp = base();
    bp.sections.benefits[0].title = "<b>Frete</b>";
    bp.brand.name = 'Loja "<x>"';
    const html = buildAnimatedHtmlPresets(bp).map((p) => (p.kind === "html" ? p.html : "")).join("");
    expect(html).toContain("&lt;b&gt;Frete&lt;/b&gt;");
    expect(html).not.toContain("<b>Frete</b>");
    expect(html).not.toContain('<x>');
  });
});

describe("geração heurística inclui as seções animadas", () => {
  it("posiciona a faixa após o hero e o editorial antes da newsletter", () => {
    const bp = base();
    const ids = (bp.sections.customSections ?? []).map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["custom-html-marquee", "custom-html-reveal"]));
    const layout = (bp.sections.layout ?? []).map((l) => l.id);
    expect(layout[layout.indexOf("hero") + 1]).toBe("custom-html-marquee");
    expect(layout[layout.indexOf("newsletter") - 1]).toBe("custom-html-reveal");
    expect(() => StoreBlueprintSchema.parse(bp)).not.toThrow();
  });

  it("a prévia compilada contém as duas seções escopadas", () => {
    const doc = compileStorefrontDocument(base());
    expect(doc).toContain("#custom-html-marquee");
    expect(doc).toContain("#custom-html-reveal");
  });
});
