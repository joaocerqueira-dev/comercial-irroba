import { describe, expect, it } from "vitest";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { compileIrrobaExport, compileStorefrontDocument } from "@/lib/irroba-blocks/compiler";
import {
  SECTION_VARIANT_VALUES,
  VARIANT_SECTIONS,
  applyVariantSafety,
  parseSectionVariants,
  pickSectionVariants,
  resolveVariant,
  type SectionVariants,
} from "@/lib/layout-patterns";
import { StoreBlueprintSchema, type StoreBlueprint } from "@/lib/types/blueprint";
import { makeSampleExtracted } from "./fixtures";

/** Fixture com 8 produtos (a vitrine em destaque pede pelo menos 5). */
function withVariants(variants: SectionVariants | undefined, productCount = 8): StoreBlueprint {
  const bp = buildHeuristicBlueprint(makeSampleExtracted());
  const products = Array.from({ length: productCount }, (_, i) => ({
    ...bp.products[i % bp.products.length],
    id: `p-${i + 1}`,
  }));
  const ids = products.map((p) => p.id);
  return {
    ...bp,
    products,
    sections: {
      ...bp.sections,
      variants,
      showcases: bp.sections.showcases.map((sc) => ({ ...sc, productIds: ids })),
    },
  };
}

const XSS = `<img src=x onerror="alert(1)">`;

function withXss(variants: SectionVariants): StoreBlueprint {
  const bp = withVariants(variants);
  return {
    ...bp,
    brand: { ...bp.brand, niche: XSS },
    products: bp.products.map((p) => ({ ...p, title: XSS, imageUrl: "javascript:alert(1)" })),
    sections: {
      ...bp.sections,
      heroSlides: bp.sections.heroSlides.map((s) => ({
        ...s,
        mode: "editorial" as const,
        headline: XSS,
        ctaHref: "javascript:alert(1)",
      })),
      benefits: bp.sections.benefits.map((b) => ({ ...b, title: XSS })),
      testimonials: bp.sections.testimonials.map((t) => ({ ...t, comment: XSS, author: XSS })),
      secondaryBanner: { ...bp.sections.secondaryBanner!, enabled: true, headline: XSS },
      slimBanner: { ...bp.sections.slimBanner!, enabled: true, mode: "designed", headline: XSS },
    },
  };
}

const ALL_NON_CLASSIC: SectionVariants[] = [
  { hero: "split", showcase: "carousel", tarja: "cards", testimonials: "carousel", secondaryBanner: "split", slimBanner: "boxed" },
  { hero: "contained", showcase: "featured", tarja: "compact", testimonials: "quote" },
];

describe("variantes de seção: schema e padrões", () => {
  it("blueprint antigo (sem variants) continua válido e resolve tudo como clássico", () => {
    const bp = withVariants(undefined);
    const parsed = StoreBlueprintSchema.parse(bp);
    expect(parsed.sections.variants).toBeUndefined();
    for (const key of VARIANT_SECTIONS) expect(resolveVariant(parsed, key)).toBe("classic");
  });

  it("valor desconhecido vira clássico sem invalidar o blueprint", () => {
    const bp = withVariants({ hero: "split" });
    const raw = { ...bp, sections: { ...bp.sections, variants: { hero: "zigzag", tarja: "cards" } } };
    const parsed = StoreBlueprintSchema.parse(raw);
    expect(parsed.sections.variants?.hero).toBeUndefined();
    expect(parsed.sections.variants?.tarja).toBe("cards");
    expect(resolveVariant(parsed, "hero")).toBe("classic");
  });

  it("pickSectionVariants é determinístico e só devolve valores conhecidos", () => {
    const input = { tone: "luxury" as const, storeName: "Loja A", productCount: 10, hasHeroImage: true };
    expect(pickSectionVariants(input)).toEqual(pickSectionVariants(input));
    const v = pickSectionVariants(input);
    for (const key of VARIANT_SECTIONS) {
      if (v[key]) expect(SECTION_VARIANT_VALUES[key] as readonly string[]).toContain(v[key]);
    }
  });

  it("lojas do mesmo tom com nomes diferentes podem sair com composições diferentes", () => {
    const names = ["Alfa", "Beta", "Gama", "Delta", "Epsilon", "Zeta", "Eta", "Teta"];
    const picks = new Set(
      names.map((storeName) =>
        JSON.stringify(pickSectionVariants({ tone: "modern", storeName, productCount: 10, hasHeroImage: true }))
      )
    );
    expect(picks.size).toBeGreaterThan(1);
  });

  it("regras de segurança: poucos produtos e sem banner real voltam ao clássico", () => {
    const safe = applyVariantSafety(
      { showcase: "featured", hero: "split" },
      { productCount: 4, hasHeroImage: false }
    );
    expect(safe).toEqual({ showcase: "classic", hero: "classic" });
    expect(applyVariantSafety({ showcase: "carousel" }, { productCount: 2, hasHeroImage: true }).showcase).toBe("classic");
    // Banner de arte pronta não tem onde pôr o texto do "dividido": vira "no container".
    expect(applyVariantSafety({ hero: "split" }, { productCount: 8, hasHeroImage: true, heroIsArtwork: true }).hero).toBe(
      "contained"
    );
  });

  it("parseSectionVariants aceita só chaves e valores conhecidos", () => {
    const out = parseSectionVariants({ hero: "split", tarja: 3, foo: "bar" }, { tarja: "compact" });
    expect(out).toEqual({ hero: "split", tarja: "compact" });
    expect(parseSectionVariants("lixo", { hero: "contained" })).toEqual({ hero: "contained" });
  });
});

describe("variantes de seção: compilador", () => {
  it("sem variants o documento é o mesmo de variants todas clássicas", () => {
    const classic = Object.fromEntries(VARIANT_SECTIONS.map((k) => [k, "classic"])) as SectionVariants;
    expect(compileStorefrontDocument(withVariants(undefined))).toBe(compileStorefrontDocument(withVariants(classic)));
  });

  it.each(ALL_NON_CLASSIC)("renderiza as classes da variante %o", (variants) => {
    const html = compileStorefrontDocument(withVariants(variants));
    for (const [key, value] of Object.entries(variants)) {
      const prefix = {
        hero: "irb-v-hero-",
        showcase: "irb-v-sc-",
        tarja: "irb-v-tarja-",
        testimonials: "irb-v-rev-",
        secondaryBanner: "irb-v-sec-",
        slimBanner: "irb-v-slim-",
      }[key];
      expect(html).toContain(`${prefix}${value}`);
    }
    // Ganchos do inspetor continuam presentes.
    for (const section of ["hero", "tarja", "showcase1", "testimonials"]) {
      expect(html).toContain(`data-irb-section="${section}"`);
    }
  });

  it.each(ALL_NON_CLASSIC)("escapa texto e neutraliza URL perigosa na variante %o", (variants) => {
    const html = compileStorefrontDocument(withXss(variants));
    expect(html).not.toContain(XSS);
    expect(html).not.toMatch(/(href|src)="javascript:/i);
  });
});

describe("variantes de seção: poucos produtos", () => {
  it("vitrine em destaque escolhida à mão com 2 produtos cai na grade clássica, no preview e na exportação", () => {
    const bp = withVariants({ showcase: "featured" }, 2);
    expect(compileStorefrontDocument(bp)).not.toContain("irb-v-sc-featured");
    expect(compileIrrobaExport(bp).htmlBlocks.some((b) => b.id.startsWith("irb-variant-showcase"))).toBe(false);
  });
});

describe("variantes de seção: exportação", () => {
  it("variante clássica não gera bloco extra", () => {
    const exp = compileIrrobaExport(withVariants(undefined));
    expect(exp.htmlBlocks.some((b) => b.id.startsWith("irb-variant-"))).toBe(false);
  });

  it("variante livre vira Conteúdo HTML e tira o módulo nativo do checklist", () => {
    const exp = compileIrrobaExport(withVariants(ALL_NON_CLASSIC[0]));
    const ids = exp.htmlBlocks.map((b) => b.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "irb-variant-hero",
        "irb-variant-tarja",
        "irb-variant-slim",
        "irb-variant-showcase-1",
        "irb-variant-secondary",
        "irb-variant-testimonials",
      ])
    );
    const hero = exp.htmlBlocks.find((b) => b.id === "irb-variant-hero")!;
    expect(hero.placementNote).toContain("Banner Versão 2");
    expect(hero.html).toContain('id="irb-variant-hero"');
    const showcase = exp.htmlBlocks.find((b) => b.id === "irb-variant-showcase-1")!;
    expect(showcase.placementNote).toContain("não atualizam sozinhos");
    expect(exp.bannerModulesChecklist.some((b) => b.slotName.startsWith("Banner Principal"))).toBe(false);
    expect(exp.bannerModulesChecklist.some((b) => b.slotName.startsWith("Banner Slim"))).toBe(false);
    expect(exp.bannerModulesChecklist.some((b) => b.slotName.startsWith("Banner Secundário"))).toBe(false);
    expect(exp.tarjaChecklist.notes).toContain("Não usar a Tarja Informativa nativa");
  });

  it("bloco exportado não leva texto sem escape", () => {
    const exp = compileIrrobaExport(withXss(ALL_NON_CLASSIC[0]));
    for (const b of exp.htmlBlocks.filter((x) => x.id.startsWith("irb-variant-"))) {
      expect(b.html).not.toContain(XSS);
      expect(b.html).not.toMatch(/(href|src)="javascript:/i);
    }
  });
});
