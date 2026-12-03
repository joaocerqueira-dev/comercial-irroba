import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildCategoryChildren,
  buildHeuristicBlueprint,
  buildLimeHeaderOverrides,
  deriveLimeHeaderInput,
  type LimeHeaderInput,
} from "@/lib/ai/architect";
import {
  extractStoreFromHtml,
  mergeNavChildren,
  MAX_NAV_CHILDREN,
  type ExtractedCategoryWithChildren,
  type ExtractedTokensWithHeaderStyle,
} from "@/lib/scraper/store-extractor";
import { LIME_HEADER_DEFAULTS } from "@/lib/layout-patterns";
import { StoreBlueprintSchema, type ExtractedStoreData } from "@/lib/types/blueprint";
import { makeSampleExtracted } from "./fixtures";

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8");

describe("extrator: subcategorias do menu aninhado", () => {
  const data = extractStoreFromHtml(fixture("menu-aninhado.html"), "https://loja.example.com/");
  const cats = data.categories as ExtractedCategoryWithChildren[];
  const byLabel = (label: string) => cats.find((c) => c.label === label);

  it("mantém só os links de 1º nível como categorias", () => {
    expect(cats.map((c) => c.label)).toEqual(["Feminino", "Masculino", "Infantil", "Acessórios", "Promoções"]);
  });

  it("ul ul: lê o 1º nível do submenu, sem neto e sem 'Ver todos'", () => {
    expect(byLabel("Feminino")?.children).toEqual([
      { label: "Vestidos", href: "https://loja.example.com/feminino/vestidos" },
      { label: "Blusas", href: "https://loja.example.com/feminino/blusas" },
      { label: "Saias", href: "https://loja.example.com/feminino/saias" },
    ]);
  });

  it(".dropdown-menu: no máximo 8 filhos e o pai li.dropdown continua categoria", () => {
    const children = byLabel("Masculino")?.children ?? [];
    expect(children).toHaveLength(MAX_NAV_CHILDREN);
    expect(children[0]).toEqual({ label: "Camisas", href: "https://loja.example.com/masculino/camisas" });
    expect(children.map((c) => c.label)).not.toContain("Bonés");
  });

  it(".categoriesList--sub", () => {
    expect(byLabel("Infantil")?.children?.map((c) => c.label)).toEqual(["Menina", "Menino", "Bebê"]);
  });

  it("[aria-haspopup] com aria-controls, sem link de carrinho", () => {
    expect(byLabel("Acessórios")?.children?.map((c) => c.label)).toEqual(["Bolsas", "Óculos"]);
  });

  it("categoria sem submenu não ganha children", () => {
    expect(byLabel("Promoções")?.children).toBeUndefined();
  });

  it("cor dos links do menu: a mais frequente no style inline", () => {
    expect((data.tokens as ExtractedTokensWithHeaderStyle).navLinkForeground).toBe("#7a1f3d");
  });

  it("tema Irroba (pralana): cor dos links e nenhum submenu", () => {
    const pralana = extractStoreFromHtml(fixture("irroba-pralana-home.html"), "https://loja.pralana.com.br/");
    expect((pralana.tokens as ExtractedTokensWithHeaderStyle).navLinkForeground).toBe("#000000");
    expect((pralana.categories as ExtractedCategoryWithChildren[]).every((c) => !c.children)).toBe(true);
  });

  it("mergeNavChildren junta os filhos pelo rótulo, sem sobrescrever os existentes", () => {
    const merged = mergeNavChildren(
      [
        { label: "Feminino", href: "/f" },
        { label: "Outra", href: "/o", children: [{ label: "X", href: "/x" }] },
        { label: "Sem", href: "/s" },
      ],
      [
        { label: "feminino", href: "/f", children: [{ label: "Vestidos", href: "/v" }] },
        { label: "Outra", href: "/o", children: [{ label: "Y", href: "/y" }] },
      ]
    );
    expect(merged[0].children).toEqual([{ label: "Vestidos", href: "/v" }]);
    expect(merged[1].children).toEqual([{ label: "X", href: "/x" }]);
    expect(merged[2].children).toBeUndefined();
  });
});

function withTokens(tokens: Partial<ExtractedTokensWithHeaderStyle>, extra: Partial<ExtractedStoreData> = {}) {
  const base = makeSampleExtracted(extra);
  return { ...base, tokens: { ...base.tokens, ...tokens } as ExtractedStoreData["tokens"] };
}

describe("architect: cabeçalho LIME no blueprint", () => {
  it("só formato novo válido no schema; home/otherPages completos", () => {
    const bp = buildHeuristicBlueprint(withTokens({ headerBackground: "#ffffff", headerForeground: "#222222" }));
    expect(StoreBlueprintSchema.safeParse(bp).success).toBe(true);
    const h = bp.visualOverrides.header;
    expect(h.filled).toBe(true);
    expect(Object.keys(h.home).sort()).toEqual(Object.keys(LIME_HEADER_DEFAULTS.home).sort());
    expect(h.home.menu.background).toBe("#FFFFFF");
    expect(h.home.buttons.foreground).toBe("#222222");
    expect(h.home.categoryLink.foreground).toBe("#222222");
    expect(h.home.logo).toEqual({ url: "", hoverUrl: "", hoverFilter: "none" });
    expect(h.home.gradientEnabled).toBe(false);
    expect(h.home.menu.gradientStart).toBe(bp.theme.primaryBackground);
    expect(h.home.menu.gradientEnd).toBe(bp.theme.secondaryBackground);
    // Defaults LIME no que não vem da origem
    expect(h.home.subcategory.fontSize).toBe(LIME_HEADER_DEFAULTS.home.subcategory.fontSize);
    expect(h.home.categoryLink.align).toBe("center");
  });

  it("posição: static vira relative nos dois escopos; sticky fica sticky", () => {
    const rel = buildHeuristicBlueprint(withTokens({ headerBackground: "#ffffff" })).visualOverrides.header;
    expect([rel.home.position, rel.otherPages.position]).toEqual(["relative", "relative"]);
    const sticky = buildHeuristicBlueprint(withTokens({ headerBackground: "#ffffff", headerPosition: "sticky" }))
      .visualOverrides.header;
    expect([sticky.home.position, sticky.otherPages.position]).toEqual(["sticky", "sticky"]);
  });

  it("overlay sem fundo: Home fixa e transparente sobre o banner, demais páginas opacas", () => {
    const h = buildHeuristicBlueprint(
      withTokens({
        headerIsOverlay: true,
        headerBackground: undefined,
        headerForeground: "rgb(255, 255, 255)",
        bodyBackground: "#FFFFFF",
      })
    ).visualOverrides.header;
    expect(h.home.position).toBe("fixed");
    expect(h.home.menu.opacity).toBe(0);
    expect(h.home.buttons.opacity).toBe(0);
    expect(h.home.buttons.foreground).toBe("#FFFFFF");
    expect(h.home.menuHover.opacity).toBe(1);
    expect(h.home.buttonsHover.foreground).toBe("#111827");
    // Logo claro sobre o banner, fundo claro na interação: inverte
    expect(h.home.logo.hoverFilter).toBe("grayscale(100%) invert(1)");
    expect(h.otherPages.position).toBe("sticky");
    expect(h.otherPages.menu.opacity).toBe(1);
    expect(h.otherPages.buttons.foreground).toBe("#111827");
    expect(h.otherPages.logo.hoverFilter).toBe("none");
  });

  it("overlay com fundo próprio: Home fixa e opaca", () => {
    const h = buildHeuristicBlueprint(withTokens({ headerIsOverlay: true, headerBackground: "#101010" }))
      .visualOverrides.header;
    expect(h.home.position).toBe("fixed");
    expect(h.home.menu.opacity).toBe(1);
    expect(h.home.menu.background).toBe("#101010");
    expect(h.home.buttons.foreground).toBe("#FFFFFF");
  });

  it("cor, caixa e tamanho dos links do menu e tamanho do logo", () => {
    const h = buildHeuristicBlueprint(
      withTokens({
        headerBackground: "#ffffff",
        navLinkForeground: "rgb(122, 31, 61)",
        navLinkTransform: "capitalize",
        navLinkFontSizePx: 15.5,
        logoWidthPx: 160.4,
        logoHeightPx: 48,
      })
    ).visualOverrides.header;
    expect(h.home.categoryLink.foreground).toBe("#7A1F3D");
    expect(h.home.categoryLink.foregroundHover).toBe("#7A1F3D");
    expect(h.home.subcategory.foreground).toBe("#7A1F3D");
    expect(h.home.categoryLink.transform).toBe("capitalize");
    expect(h.home.categoryLink.fontSize).toBe(16);
    expect(h.logoSize).toEqual({ widthPx: 160, heightPx: 48, mobileWidthPx: 0, mobileHeightPx: 0 });
  });

  it("cor de link ilegível sobre o fundo cai na cor do cabeçalho", () => {
    const h = buildHeuristicBlueprint(
      withTokens({ headerBackground: "#ffffff", headerForeground: "#111111", navLinkForeground: "#fefefe" })
    ).visualOverrides.header;
    expect(h.home.categoryLink.foreground).toBe("#111111");
  });

  it("sem dado de tamanho do logo: automático (0)", () => {
    const h = buildHeuristicBlueprint(withTokens({ logoHeightPx: 40 })).visualOverrides.header;
    expect(h.logoSize).toEqual(LIME_HEADER_DEFAULTS.logoSize);
  });

  it("buildLimeHeaderOverrides: posição default da IA vira relative", () => {
    const input: LimeHeaderInput = {
      ...deriveLimeHeaderInput(makeSampleExtracted(), {
        background: "#FFFFFF",
        foreground: "#111827",
        gradientStart: "#000000",
        gradientEnd: "#FFFFFF",
      }),
      position: "default",
    };
    const h = buildLimeHeaderOverrides(input);
    expect(h.home.position).toBe("relative");
    expect(h.otherPages.position).toBe("relative");
  });
});

describe("architect: subcategorias no blueprint", () => {
  it("leva os filhos da extração com href âncora, até 8 e sem repetir", () => {
    const children = Array.from({ length: 10 }, (_, i) => ({ label: `Sub ${i % 9}`, href: `/s${i}` }));
    const ex = makeSampleExtracted({
      categories: [
        { label: "Feminino", href: "/f", children: [{ label: "Feminino", href: "/f" }, ...children] },
        { label: "Masculino", href: "/m" },
      ] as ExtractedCategoryWithChildren[],
    });
    const bp = buildHeuristicBlueprint(ex);
    const fem = bp.sections.categories[0];
    expect(fem.children).toHaveLength(8);
    expect(fem.children[0]).toEqual({ label: "Sub 0", href: "#cat-1-1" });
    expect(fem.children[7]).toEqual({ label: "Sub 7", href: "#cat-1-8" });
    expect(bp.sections.categories[1].children).toEqual([]);
  });

  it("buildCategoryChildren ignora children malformado", () => {
    const cat = { label: "A", href: "/a", children: "x" } as unknown as ExtractedStoreData["categories"][number];
    expect(buildCategoryChildren(cat, 0)).toEqual([]);
  });

  it("do HTML de fixture ao blueprint", () => {
    const data = extractStoreFromHtml(fixture("menu-aninhado.html"), "https://loja.example.com/");
    const bp = buildHeuristicBlueprint(data);
    expect(bp.sections.categories[0].children.map((c) => c.label)).toEqual(["Vestidos", "Blusas", "Saias"]);
    expect(bp.visualOverrides.header.home.categoryLink.foreground).toBe("#7A1F3D");
    expect(StoreBlueprintSchema.safeParse(bp).success).toBe(true);
  });
});
