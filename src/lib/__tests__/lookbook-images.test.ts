import { describe, expect, it } from "vitest";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { buildEditorialGalleryHtmlBlock } from "@/lib/irroba-blocks/compiler/html-blocks";
import { pinLegacyLookbookImages, resolveLookbookImages } from "@/lib/irroba-blocks/lookbook-images";
import { getNormalizedSectionLayout, StoreBlueprintSchema, type StoreBlueprint } from "@/lib/types/blueprint";
import { makeSampleExtracted } from "./fixtures";

function legacyBlueprint(): StoreBlueprint {
  const bp = StoreBlueprintSchema.parse(buildHeuristicBlueprint(makeSampleExtracted()));
  return {
    ...bp,
    sections: {
      ...bp.sections,
      lookbook: undefined,
      secondaryBanner: {
        enabled: true,
        imageUrl: "https://cdn.exemplo.com/banner-secundario.jpg",
        headline: "Campanha",
        subheadline: "",
        ctaText: "Ver",
        backgroundColor: "#000000",
      },
    },
  } as StoreBlueprint;
}

describe("Lookbook (Conteúdo HTML) separado do Banner Versão 2", () => {
  it("blueprint antigo mantém a foto que exibia, agora como foto própria", () => {
    const pinned = pinLegacyLookbookImages(legacyBlueprint());
    expect(pinned.sections.lookbook?.mainImageUrl).toBe("https://cdn.exemplo.com/banner-secundario.jpg");
  });

  it("trocar a imagem do banner não altera a foto do Lookbook", () => {
    const pinned = pinLegacyLookbookImages(legacyBlueprint());
    const edited: StoreBlueprint = {
      ...pinned,
      sections: {
        ...pinned.sections,
        secondaryBanner: { ...pinned.sections.secondaryBanner!, imageUrl: "https://cdn.exemplo.com/novo.jpg" },
        hero: { ...pinned.sections.hero, imageUrl: "https://cdn.exemplo.com/novo-hero.jpg" },
      },
    };
    expect(resolveLookbookImages(edited).main).toBe("https://cdn.exemplo.com/banner-secundario.jpg");
  });

  it("sem foto própria, o Lookbook nunca usa a imagem dos banners", () => {
    const bp = pinLegacyLookbookImages(legacyBlueprint());
    const cleared: StoreBlueprint = {
      ...bp,
      sections: { ...bp.sections, lookbook: { ...bp.sections.lookbook!, mainImageUrl: "" } },
    };
    const main = resolveLookbookImages(cleared).main;
    expect(main).not.toBe(cleared.sections.secondaryBanner?.imageUrl);
    expect(main).not.toBe(cleared.sections.hero.imageUrl);
  });

  it("não reescreve um Lookbook que já existe", () => {
    const bp = pinLegacyLookbookImages(legacyBlueprint());
    expect(pinLegacyLookbookImages(bp)).toBe(bp);
  });
});

describe("Seção padrão excluída", () => {
  it("continua excluída após normalizar o layout", () => {
    const layout = getNormalizedSectionLayout(undefined, []).map((s) =>
      s.id === "secondaryBanner" ? { ...s, enabled: false, removed: true } : s
    );
    const again = getNormalizedSectionLayout(layout, []);
    expect(again.find((s) => s.id === "secondaryBanner")).toMatchObject({ enabled: false, removed: true });
    expect(again.filter((s) => s.id === "secondaryBanner")).toHaveLength(1);
  });
});

describe("Galeria Editorial separada do Banner Principal", () => {
  it("cards sem imagem nunca usam a foto do banner", () => {
    const base = StoreBlueprintSchema.parse(buildHeuristicBlueprint(makeSampleExtracted()));
    const heroUrl = "https://cdn.exemplo.com/banner-principal.jpg";
    const bp: StoreBlueprint = {
      ...base,
      products: base.products.slice(0, 1),
      sections: {
        ...base.sections,
        hero: { ...base.sections.hero, imageUrl: heroUrl },
        moodBanners: [],
        categories: [
          { label: "A", href: "#a", imageUrl: "", children: [] },
          { label: "B", href: "#b", imageUrl: "", children: [] },
        ],
      },
    } as StoreBlueprint;
    expect(buildEditorialGalleryHtmlBlock(bp).html).not.toContain(heroUrl);
  });
});
