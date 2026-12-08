import { describe, expect, it } from "vitest";
import { buildHeuristicBlueprint as buildHeuristicBlueprintRaw } from "@/lib/ai/architect";
import { contrastRatio } from "@/lib/ai/color-utils";
import {
  compileIrrobaExport,
  compileProductsCsv,
  compileStorefrontDocument,
} from "@/lib/irroba-blocks/compiler";
import { PRODUCT_CARD_DEFAULTS } from "@/lib/layout-patterns";
import type { ExtractedStoreData } from "@/lib/types/blueprint";

/** Corpo do primeiro bloco CSS com exatamente este seletor. */
function cssBlock(html: string, selector: string): string {
  const start = html.indexOf(`    ${selector} {\n`);
  if (start < 0) return "";
  return html.slice(start, html.indexOf("}", start));
}

/** Estes testes cobrem o template clássico do LIME: zera as variantes escolhidas pela heurística. */
function buildHeuristicBlueprint(extracted: ExtractedStoreData) {
  const bp = buildHeuristicBlueprintRaw(extracted);
  return { ...bp, sections: { ...bp.sections, variants: undefined } };
}

function makeSampleExtracted(overrides: Partial<ExtractedStoreData> = {}): ExtractedStoreData {
  return {
    sourceUrl: "https://estiloveggieshoes.com.br/",
    detectedPlatform: "Nuvemshop",
    storeName: "Estilo Veggie Shoes",
    description: "Calçados veganos feitos no Brasil sem crueldade animal.",
    logoUrl: "https://cdn.example.com/logo.png",
    tokens: {
      bodyBackground: "#FFFFFF",
      bodyForeground: "#111827",
      primaryButtonBg: "#026526",
      headerIsOverlay: false,
      headingFont: "Montserrat",
      bodyFont: "Poppins",
      borderRadiusPx: 8,
    },
    sectionHeadings: [],
    categories: [
      { label: "Botas", href: "https://estiloveggieshoes.com.br/botas" },
      { label: "Tênis", href: "https://estiloveggieshoes.com.br/tenis" },
    ],
    banners: [{ imageUrl: "https://cdn.example.com/hero.jpg", alt: "Coleção Vegana", slot: "hero" }],
    products: [
      {
        id: "p1",
        title: "Bota Vegana Classic",
        price: 299.9,
        compareAtPrice: 349.9,
        imageUrl: "https://cdn.example.com/bota.jpg",
        images: ["https://cdn.example.com/bota.jpg"],
        category: "Botas",
        categories: ["Botas"],
      },
      {
        id: "p2",
        title: "Tênis Ecológico Urban",
        price: 249.0,
        imageUrl: "https://cdn.example.com/tenis.jpg",
        images: ["https://cdn.example.com/tenis.jpg"],
        category: "Tênis",
        categories: ["Tênis"],
      },
    ],
    contacts: {
      whatsapp: "5511988887777",
      instagram: "https://instagram.com/estiloveggieshoes",
      email: "contato@estiloveggieshoes.com.br",
    },
    ...overrides,
  };
}

describe("Irroba LIME Compiler & Export", () => {
  it("compiles a complete standalone storefront document with LIME CSS variables", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const html = compileStorefrontDocument(bp);

    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("--primary-background: #026526");
    expect(html).toContain("--title-font-family:");
    expect(html).toContain("Bota Vegana Classic");
    expect(html).toMatch(/R\$\s*299,90/);
    expect(html).toContain("theme-_lime");
    expect(html).toContain("Material+Symbols+Outlined");
    expect(html).toContain("irb-view-category");
    expect(html).toContain("irb-view-product");
    expect(html).not.toContain("🛒");
    expect(html).toContain("data:image/svg+xml");
  });

  it("uses extracted site-images for benefits banner when available", () => {
    const bp = buildHeuristicBlueprint(
      makeSampleExtracted({
        banners: [
          { imageUrl: "https://cdn.example.com/hero.jpg", slot: "hero" },
          { imageUrl: "https://cdn.example.com/benefit1.webp", slot: "benefits" },
          { imageUrl: "https://cdn.example.com/benefit2.webp", slot: "benefits" },
        ],
      })
    );
    expect(bp.sections.benefitsBanner?.mode).toBe("site-images");
    expect(bp.sections.benefitsBanner?.siteImageUrls).toEqual([
      "https://cdn.example.com/benefit1.webp",
      "https://cdn.example.com/benefit2.webp",
    ]);
    const html = compileStorefrontDocument(bp);
    expect(html).toContain("https://cdn.example.com/benefit1.webp");
  });

  it("sanitizes XSS payloads from scraped store names, product titles, and URLs", () => {
    const bp = buildHeuristicBlueprint(
      makeSampleExtracted({
        storeName: 'Loja <script>alert("xss")</script>',
        products: [
          {
            id: "xss-1",
            title: 'Sapato <img src=x onerror="alert(1)">',
            price: 150,
            imageUrl: "javascript:alert(1)",
            images: [],
            category: "<b>Teste</b>",
            categories: [],
          },
        ],
      })
    );

    const html = compileStorefrontDocument(bp);
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).not.toContain('onerror="alert(1)"');
    expect(html).not.toContain("javascript:alert(1)");
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });

  it("separates native Irroba modules (Banners, Tarja, Product Lists) and reserves Conteúdo HTML for 2 editorial blocks", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const exported = compileIrrobaExport(bp);

    expect(exported.limeSettings.length).toBeGreaterThanOrEqual(10);
    expect(exported.themeVisualChecklist.length).toBeGreaterThanOrEqual(6);
    expect(exported.bannerModulesChecklist.length).toBeGreaterThanOrEqual(1);
    expect(exported.bannerModulesChecklist[0]?.bannerType).toBe("Carrossel");
    expect(exported.bannerModulesChecklist[0]?.recommendedSize).toContain("1920");

    expect(exported.tarjaChecklist.moduleName).toContain("Tarja Informativa");
    expect(exported.tarjaChecklist.items.length).toBeGreaterThanOrEqual(1);
    expect(exported.productListsChecklist.length).toBeGreaterThanOrEqual(1);

    // Conteúdo HTML: 2 blocos editoriais (só CSS inline) + 2 seções animadas da proposta
    expect(exported.htmlBlocks.map((b) => b.id)).toEqual([
      "irb-html-editorial-gallery",
      "irb-html-editorial-lookbook",
      "custom-html-marquee",
      "custom-html-reveal",
    ]);
    expect(exported.htmlBlocks[0]?.id).toBe("irb-html-editorial-gallery");
    expect(exported.htmlBlocks[0]?.html).toContain('referrerpolicy="no-referrer"');
    expect(exported.htmlBlocks[0]?.html).toContain("100vw");
    expect(exported.htmlBlocks[1]?.id).toBe("irb-html-editorial-lookbook");
    expect(exported.htmlBlocks[1]?.html).toContain("100vw");

    for (const blk of exported.htmlBlocks.slice(0, 2)) {
      expect(blk.html).toContain("style=");
      expect(blk.html.toLowerCase()).not.toContain("<style");
      expect(blk.html.toLowerCase()).not.toContain("<script");
    }
    expect(exported.customCss).toContain(".product.product-grid");
  });

  it("renders LIME icon-only header with pop-up search modal, clean resizable benefits banner, and honors custom section layout order/visibility", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.sections.benefitsBanner = {
      mode: "generated-art",
      backgroundColor: "#F4F4F5",
      textColor: "#111827",
      siteImageUrls: [],
      maxHeightPx: 92,
      maxWidthPx: 1080,
      paddingY: 8,
    };
    bp.sections.layout = [
      { id: "showcase1", label: "Vitrine Principal", irrobaModule: "Listas de Produtos", enabled: true },
      { id: "hero", label: "Banner Principal", irrobaModule: "Banner Versão 2", enabled: true },
      { id: "tarja", label: "Tarja de Benefícios", irrobaModule: "Tarja Informativa", enabled: true },
      { id: "newsletter", label: "Newsletter", irrobaModule: "Newsletter", enabled: false },
    ];
    const html = compileStorefrontDocument(bp);

    // LIME icon-only header + pop-up search modal
    expect(html).toContain('id="irb-toggle-search"');
    expect(html).toContain('id="irb-search-modal"');
    expect(html).toContain('role="dialog"');
    expect(html).not.toContain('<span class="headerActionLabel">Entrar</span>');
    expect(html).not.toContain('<span class="headerActionLabel">Sacola</span>');

    // Resizable benefits banner without top/bottom accent lines
    expect(html).toContain("max-height:92px");
    expect(html).toContain("max-width:1080px");
    expect(html).not.toContain(encodeURIComponent('height="3"'));

    // Reordered sections: showcase1 appears before hero, and disabled newsletter is omitted
    const showcasePos = html.indexOf('data-irb-section="showcase1"');
    const heroPos = html.indexOf('data-irb-section="hero"');
    expect(showcasePos).toBeGreaterThan(-1);
    expect(heroPos).toBeGreaterThan(showcasePos);
    expect(html).not.toContain('data-irb-section="newsletter"');
  });

  it("preserves original client monochrome/cream palette without forcing green and emits designInsights", () => {
    const bp = buildHeuristicBlueprint(
      makeSampleExtracted({
        tokens: {
          bodyBackground: "#FFFFFF",
          bodyForeground: "#111111",
          surfaceBackground: "#F3EFE8",
          primaryButtonBg: "#000000",
          primaryButtonColor: "#FFFFFF",
          footerBackground: "#141414",
          footerForeground: "#FFFFFF",
          headerIsOverlay: false,
        },
      })
    );

    expect(bp.theme.primaryBackground).toBe("#000000");
    expect(bp.theme.neutralBackground).toBe("#F3EFE8");
    expect(bp.theme.secondaryBackground).toBe("#141414");
    expect(bp.designInsights.some((i) => i.severity === "suggestion")).toBe(true);
    expect(bp.sections.heroSlides[0]?.mode).toBe("artwork");
  });

  it("compiles products CSV with UTF-8 BOM and PT-BR decimal separator", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const csv = compileProductsCsv(bp);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Bota Vegana Classic");
    expect(csv).toContain("299,90");
    expect(csv).toContain("349,90");
  });

  it('renders single-word moodSectionTitle "Coleções" as "Explore Coleções" without "Coleções Exclusiva"', () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.sections.moodSectionTitle = "Coleções";
    const html = compileStorefrontDocument(bp);

    expect(html).not.toContain("Coleções Exclusiva");
    expect(html).toMatch(/Explore\s*<em[^>]*>Coleções<\/em>/);
  });

  it("renders apparel size grid (PP–GG) instead of shoe sizes (34–40) for clothing stores", () => {
    const bp = buildHeuristicBlueprint(
      makeSampleExtracted({
        storeName: "Ateliê Moda Vegana",
        description: "Roupas autorais e sustentáveis sem crueldade animal.",
        categories: [
          { label: "Blazers", href: "https://example.com/blazers" },
          { label: "Camisetas", href: "https://example.com/camisetas" },
          { label: "Vestidos", href: "https://example.com/vestidos" },
        ],
        products: [
          {
            id: "a1",
            title: "Blazer Alfaiataria Linho",
            price: 389.9,
            imageUrl: "https://cdn.example.com/blazer.jpg",
            images: ["https://cdn.example.com/blazer.jpg"],
            category: "Blazers",
            categories: ["Blazers"],
          },
          {
            id: "a2",
            title: "Camiseta Algodão Orgânico",
            price: 129.9,
            imageUrl: "https://cdn.example.com/camiseta.jpg",
            images: ["https://cdn.example.com/camiseta.jpg"],
            category: "Camisetas",
            categories: ["Camisetas"],
          },
          {
            id: "a3",
            title: "Vestido Midi Fluido",
            price: 279.9,
            imageUrl: "https://cdn.example.com/vestido.jpg",
            images: ["https://cdn.example.com/vestido.jpg"],
            category: "Vestidos",
            categories: ["Vestidos"],
          },
        ],
      })
    );

    const html = compileStorefrontDocument(bp);
    expect(html).toContain('data-size-opt="PP"');
    expect(html).toContain('data-size-opt="M"');
    expect(html).toContain('data-size-opt="G"');
    expect(html).not.toContain('data-size-opt="34"');
    expect(html).not.toContain('data-size-opt="40"');
  });

  it("usa a grid mobile first do LIME (menu, conta, logo, busca, sacola) com botões de 40px", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const html = compileStorefrontDocument(bp);

    expect(html).toContain('grid-template-areas:"categories account logo search cart";grid-template-columns:repeat(2,40px) 1fr repeat(2,40px)');
    expect(html).toContain("header .btn-icon{flex-shrink:0;height:40px;padding:0;width:40px}");
    expect(html).toContain("@media (max-width: 1023px)");
    expect(html).toContain("@media (min-width: 1024px)");
  });

  it("auto-fixes dark foregrounds (#333333) on dark announcement and footer backgrounds for WCAG legibility", () => {
    const bp = buildHeuristicBlueprint(
      makeSampleExtracted({
        tokens: {
          bodyBackground: "#FFFFFF",
          bodyForeground: "#111827",
          primaryButtonBg: "#026526",
          announcementBackground: "#111827",
          announcementForeground: "#333333",
          footerBackground: "#141414",
          footerForeground: "#333333",
          headerIsOverlay: false,
        },
      })
    );

    expect(bp.visualOverrides.announcement.foreground).not.toBe("#333333");
    expect(
      contrastRatio(
        bp.visualOverrides.announcement.background,
        bp.visualOverrides.announcement.foreground
      )
    ).toBeGreaterThanOrEqual(4.5);

    expect(bp.theme.secondaryForeground).not.toBe("#333333");
    expect(bp.visualOverrides.footer.foreground).not.toBe("#333333");
    expect(
      contrastRatio(bp.visualOverrides.footer.background, bp.visualOverrides.footer.foreground)
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(
        bp.visualOverrides.footer.legalBackground,
        bp.visualOverrides.footer.legalForeground
      )
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("applies desktop single-line nav, editorial top contrast, compact 6-item tarja, Escape/backdrop modal close, and PDP reset", () => {
    const bp = buildHeuristicBlueprint(
      makeSampleExtracted({
        banners: [
          { imageUrl: "https://cdn.example.com/hero.jpg", slot: "hero" },
          ...Array.from({ length: 6 }, (_, i) => ({
            imageUrl: `https://cdn.example.com/benefit-${i + 1}.webp`,
            slot: "benefits" as const,
          })),
        ],
      })
    );

    const html = compileStorefrontDocument(bp);
    expect(html).toContain("rgba(0,0,0,0.52) 0%,rgba(0,0,0,0.16) 24%");
    expect(html).toContain("background:rgba(0,0,0,0.3);padding:4px 9px;border-radius:999px;");
    expect(html).toContain("flex:1 1 120px;max-width:195px;");
    expect(html).toContain("gap:12px;");
    expect(html).toContain("accountModal.classList.remove('open')");
    expect(html).toContain("cartDrawer.classList.remove('open')");
    expect(html).toContain("mobileDrawer.classList.remove('open')");
    expect(html).toContain("if (e.target === accountModalEl) accountModalEl.classList.remove('open');");
    expect(html).toContain("document.querySelectorAll('.pdpSizeBtn')");
    expect(html).toContain("cepInput.value = ''");
  });
});

describe("XSS no documento compilado", () => {
  it("escapa texto do botão de compra dentro do <script>", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.visualOverrides.pageProduct.buyButtonText = "</script><img src=x onerror=alert(1)>";
    const html = compileStorefrontDocument(bp);
    expect(html).not.toContain("</script><img src=x");
  });

  it("injeta o inspetor visual Irroba apenas quando studioInspector está ativo", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const cleanHtml = compileStorefrontDocument(bp);
    const studioHtml = compileStorefrontDocument(bp, undefined, { studioInspector: true });

    expect(cleanHtml).not.toContain("irb-studio-inspector-js");
    expect(studioHtml).toContain("irb-studio-inspector-js");
    expect(studioHtml).toContain("irb-studio-hover-badge");
    expect(studioHtml).toContain("Clique para editar");
  });

  it("respeita prefers-reduced-motion e usa fonte de sistema no badge do inspetor", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const studioHtml = compileStorefrontDocument(bp, undefined, { studioInspector: true });
    expect(compileStorefrontDocument(bp)).toContain("@media (prefers-reduced-motion: reduce)");
    const badgeCss = studioHtml.slice(studioHtml.indexOf("#irb-studio-active-badge {"));
    expect(badgeCss.slice(0, 300)).not.toContain("Montserrat");
  });

  it("aplica posicionamento overlay/sticky, opacidade 100% transparente sem afetar logo, hover de links, tamanhos em PX nos banners, dropdown de conta e ticker na barra superior", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.visualOverrides.header.home.position = "fixed";
    bp.visualOverrides.header.home.menu.opacity = 0;
    bp.visualOverrides.header.home.categoryLink.foregroundHover = "#FF3366";
    bp.visualOverrides.banner.heightPx = 620;
    bp.visualOverrides.banner.customWidthPx = 1140;
    if (bp.sections.slimBanner) {
      bp.sections.slimBanner.heightPx = 110;
      bp.sections.slimBanner.widthPx = 980;
    }
    bp.visualOverrides.announcement = {
      ...bp.visualOverrides.announcement,
      background: "#111827",
      foreground: "#FFFFFF",
      messages: ["Frete grátis acima de R$ 199", "5% OFF no PIX imediato"],
      rollingEnabled: true,
      intervalSeconds: 3,
      transitionMode: "slide-up",
    };

    const html = compileStorefrontDocument(bp);

    const homeVars = cssBlock(html, ".common-home");
    expect(homeVars).toContain("--header-position: fixed;");
    expect(homeVars).toContain("--headerContent-background-opacity: 0;");
    expect(homeVars).toMatch(/--headerContent-background: color-mix\(in srgb, #[0-9A-Fa-f]{3,8} 0%, transparent\);/);
    expect(homeVars).toContain("--categoryLink-foreground-hover: color-mix(in srgb, #FF3366 100%, transparent);");
    // A opacidade do fundo não vai para o logo
    expect(html).not.toMatch(/\.headerContent_logo[^{]*\{[^}]*opacity:/);
    expect(html).toContain("height: 620px;");
    expect(html).toContain("max-width:1140px;");
    expect(html).toContain("min-height:110px;");
    expect(html).toContain("max-width:980px;");
    expect(html).toContain('id="irb-account-dropdown"');
    expect(html).toContain('id="irb-account-backdrop"');
    expect(html).toContain("<span>Entrar</span>");
    expect(html).toContain("<span>Criar conta</span>");
    expect(html).toContain('id="irb-overline-ticker"');
    expect(html).toContain('data-interval-ms="3000"');
    expect(html).toContain("Frete grátis acima de R$ 199");
    expect(html).toContain("5% OFF no PIX imediato");
  });

  it("compila seções dinâmicas adicionadas, overrides HTML editoriais, CSS slide-horizontal, nav sem Início, filtro na esquerda e rodapé LIME completo", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.visualOverrides.announcement.transitionMode = "slide-horizontal";
    bp.visualOverrides.announcement.messages = [
      "Frete grátis acima de R$ 199",
      "5% OFF no PIX imediato",
    ];
    bp.footer.facebook = "https://facebook.com/estiloveggie";
    bp.footer.phone = "(16) 3333-1234";
    bp.footer.openingHours = "Seg. à Sex. 09h às 18h";
    bp.footer.cnpj = "12.345.678/0001-90";
    bp.sections.editorialGalleryCustomHtml = '<div style="padding:20px;">Galeria IA</div>';
    bp.sections.customSections = [
      {
        id: "custom-html-1",
        kind: "html",
        title: "Bloco Institucional IA",
        width: "container",
        html: '<div style="padding:24px;"><p>Bloco Customizado</p><script>evil()</script></div>',
      },
      {
        id: "custom-gallery-1",
        kind: "gallery",
        title: "Galeria Extra",
        columns: 3,
        items: [
          {
            id: "g1",
            title: "Card Extra",
            subtitle: "Coleção",
            imageUrl: "https://cdn.example.com/card.jpg",
            href: "#vitrines",
            enabled: true,
          },
        ],
      },
    ];
    bp.sections.layout = [
      { id: "hero", label: "Banner Principal", irrobaModule: "Banner Versão 2", enabled: true },
      { id: "custom-html-1", label: "Bloco Institucional IA", irrobaModule: "Conteúdo HTML", enabled: true, isCustom: true, customKind: "html" },
      { id: "custom-gallery-1", label: "Galeria Extra", irrobaModule: "Conteúdo HTML · Galeria", enabled: true, isCustom: true, customKind: "gallery" },
    ];

    const html = compileStorefrontDocument(bp, undefined, { studioInspector: true });
    // Seções customizadas e override HTML editorial sanitizado
    expect(html).toContain('data-irb-custom-section="custom-html-1"');
    expect(html).toContain("Bloco Customizado");
    expect(html).not.toContain("<script>evil()</script>");
    expect(html).toContain('data-irb-custom-section="custom-gallery-1"');
    expect(html).toContain("Galeria IA");

    // Exportação inclui os blocos HTML extras somente quando presentes
    const exported = compileIrrobaExport(bp);
    expect(exported.htmlBlocks.length).toBeGreaterThan(2);
    expect(exported.htmlBlocks.some((b) => b.name.includes("Bloco Institucional IA"))).toBe(true);

    // Overline slide-horizontal com especificidade alta e classe is-resetting
    expect(html).toContain('.overlineModule--ticker[data-transition="slide-horizontal"] .overlineModule__slide.is-active');
    expect(html).toContain(".overlineModule--ticker .overlineModule__slide.is-resetting");

    // Menu de categorias do LIME (desktop e drawer mobile são o mesmo #categories-content) sem "Início"
    const desktopNavMatch = html.match(/<ul class="categoriesList nav[\s\S]*?<\/ul>\s*<\/div>/);
    expect(desktopNavMatch?.[0] ?? "").toContain("categoriesList__item");
    expect(desktopNavMatch?.[0] ?? "").not.toMatch(/>\s*Início\s*</i);
    const mobileNavMatch = html.match(/id="irb-mobile-drawer"[\s\S]*?<\/aside>/);
    expect(mobileNavMatch?.[0] ?? "").not.toMatch(/>\s*Início\s*</i);

    // Filtro lateral esquerdo na tela de categoria + rodapé LIME completo
    expect(html).toContain('id="irb-cat-sidebar"');
    expect(html).toContain("pageColumnLeft categorySidebar");
    expect(html).toContain("footerContent--top footerContent--layout1");
    expect(html).toContain("footerContent--bottom");
    expect(html).toContain("footer-legal-info");
    expect(html).toContain("12.345.678/0001-90");
    expect(html).toContain("(16) 3333-1234");
  });
});

describe("auditoria: tarja customizada", () => {
  it("não injeta HTML pelo fallback de cor do tema", async () => {
    const { renderCustomSectionHtml } = await import("@/lib/irroba-blocks/compiler/sections/custom");
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.theme.neutralBackground = '"><img src=x onerror=alert(1)>';
    const html = renderCustomSectionHtml(
      { id: "t1", kind: "tarja", title: "T", items: [{ icon: "truck", title: "Frete", subtitle: "Grátis" }] } as never,
      bp,
      new Map(),
      []
    );
    expect(html).not.toContain("onerror");
    expect(html).toContain("Frete");
  });
});

describe("cabeçalho LIME (Entrega B)", () => {
  function lime() {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.sections.categories[0].children = [
      { label: "Essenciais", href: "#" },
      { label: "Assinatura", href: "#" },
    ];
    return bp;
  }

  it("monta o DOM do LIME com a ordem categories, account, logo, search, cart e os IDs do contrato", () => {
    const html = compileStorefrontDocument(lime());
    const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
    expect(header).toMatch(/<header data-component="header" class="irb-header[^"]*" data-irb-header>/);
    const order = [
      "headerContent_categories",
      "headerContent_account",
      "headerContent_logo",
      "headerContent_search",
      "headerContent_cart",
    ].map((c) => header.indexOf(`class="${c}"`));
    expect(order.every((i) => i > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const id of [
      "irb-open-mobile-menu",
      "irb-go-home-logo",
      "irb-toggle-search",
      "irb-open-account",
      "irb-account-wrap",
      "irb-account-dropdown",
      "irb-open-cart",
      "irb-cart-count",
      "categories-content",
      "header-desktop-logo",
      "default_logo",
    ]) {
      expect(header).toContain(`id="${id}"`);
    }
    expect(header).toContain('data-drawer-open data-target="categories-content"');
    expect(header).toContain('<div class="dropdown" id="irb-account-wrap">');
    expect(header).toContain('<div class="search__content" aria-hidden="true"></div>');
    // O modal de busca continua fora do header
    expect(html.indexOf('id="irb-search-modal"')).toBeGreaterThan(html.indexOf("</header>"));
  });

  it("renderiza a tarja como .overlineModule dentro do header, depois do .container", () => {
    const bp = lime();
    bp.visualOverrides.announcement.messages = ["10x sem juros"];
    bp.visualOverrides.announcement.rollingEnabled = false;
    const html = compileStorefrontDocument(bp);
    const headerStart = html.indexOf("<header");
    const headerEnd = html.indexOf("</header>");
    const overline = html.indexOf('<div id="overlineModule" class="overlineModule" data-irb-overline>');
    expect(overline).toBeGreaterThan(html.indexOf('<div class="headerContent '));
    expect(overline).toBeGreaterThan(headerStart);
    expect(overline).toBeLessThan(headerEnd);
    expect(html.indexOf('class="overlineModule')).toBeGreaterThan(headerStart);
    expect(html).toContain('<div class="overlineModule__text">10x sem juros</div>');
  });

  it("renderiza subcategorias como <details> + categoriesList--sub e escapa os rótulos", () => {
    const bp = lime();
    bp.sections.categories[0].children!.push({ label: '<img src=x onerror="alert(1)">', href: "#" });
    const html = compileStorefrontDocument(bp);
    expect(html).toContain('<ul class="categoriesList categoriesList--sub categoriesList--flex">');
    expect(html).toMatch(/<details><summary><div class="categoriesList__link"><a [^>]*>Botas<\/a><svg/);
    // A subcategoria mostra o próprio rótulo e abre a página da categoria pai
    const parent = bp.sections.categories[0].label;
    expect(html).toContain(`title="Essenciais" data-filter-cat="${parent}">Essenciais</a>`);
    expect(html).not.toContain('data-filter-cat="Essenciais"');
    expect(html).not.toContain('<img src=x onerror="alert(1)">');
    // Item sem filhos não ganha <details>
    expect(html).toMatch(
      /<li class="categoriesList__item nav-item"><div class="categoriesList__link"><a [^>]*>Tênis<\/a><\/div><\/li>/
    );
    expect(html).toContain(
      "section .categoriesList--sub{align-items:flex-start;backdrop-filter:blur(var(--subcategory-background-blur,10px))"
    );
    expect(html).toContain("width:360px");
  });

  it.each([
    ["layout-1", 'grid-template-areas:"logo logo logo categories search account cart"'],
    [
      "layout-2",
      'grid-template-areas:"logo logo logo . search account cart" "categories categories categories categories categories categories categories"',
    ],
    [
      "layout-3",
      'grid-template-areas:"search . . logo . account cart" "categories categories categories categories categories categories categories"',
    ],
  ] as const)("aplica a grid desktop do %s", (layout, areas) => {
    const bp = lime();
    bp.theme.headerLayout = layout;
    const html = compileStorefrontDocument(bp);
    expect(html).toContain(`class="headerContent headerContent--${layout}`);
    expect(html).toContain(areas);
    expect(html).toContain(
      'grid-template-areas:"categories logo logo logo . search account cart";grid-template-columns:repeat(4,40px) 1fr repeat(3,40px)'
    );
  });

  it("emite as variáveis --headerContent-* (hex, opacidade e color-mix) separadas por escopo", () => {
    const bp = lime();
    bp.visualOverrides.header.home.menu.background = "#112233";
    bp.visualOverrides.header.home.menu.opacity = 0.5;
    bp.visualOverrides.header.otherPages.menu.background = "#445566";
    bp.visualOverrides.header.otherPages.menu.opacity = 1;
    bp.visualOverrides.header.otherPages.buttonsHover.foreground = "#ABCDEF";
    bp.visualOverrides.header.home.hideOnScroll = true;
    bp.visualOverrides.header.otherPages.hideOnScroll = false;
    const html = compileStorefrontDocument(bp);
    const home = cssBlock(html, ".common-home");
    const other = cssBlock(html, "body:not(.common-home)");
    expect(home).toContain("--headerContent-background-hex: #112233;");
    expect(home).toContain("--headerContent-background-opacity: 0.5;");
    expect(home).toContain("--headerContent-background: color-mix(in srgb, #112233 50%, transparent);");
    expect(home).toContain("--header-hide-on-scroll: 1;");
    expect(other).toContain("--headerContent-background: color-mix(in srgb, #445566 100%, transparent);");
    expect(other).toContain("--headerContent-btn-foreground-hover-hex: #ABCDEF;");
    expect(other).toContain("--header-hide-on-scroll: 0;");
    expect(home).not.toContain("#445566");
    expect(html).toContain('<body class="page-common-home common-home');
  });

  it("sanitiza cores e URLs do cabeçalho vindas do blueprint", () => {
    const bp = lime();
    bp.visualOverrides.header.home.menu.background = "red;}</style><script>alert(1)</script>";
    bp.visualOverrides.header.home.logo.url = "javascript:alert(1)";
    bp.visualOverrides.header.home.logo.hoverUrl = '" onerror="alert(1)';
    const html = compileStorefrontDocument(bp);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("javascript:alert(1)");
    expect(html).not.toContain('onerror="alert(1)"');
    expect(cssBlock(html, ".common-home")).toContain("--headerContent-background-hex: #ffffff;");
  });

  it("liga filled e gradiente pelas classes do LIME", () => {
    const bp = lime();
    bp.visualOverrides.header.filled = true;
    bp.visualOverrides.header.home.gradientEnabled = true;
    bp.visualOverrides.header.otherPages.gradientEnabled = false;
    const html = compileStorefrontDocument(bp);
    expect(html).toContain('class="irb-header filled"');
    expect(html).toMatch(
      /class="headerContent headerContent--layout-\d headerContent--gradient" data-gradient-home="1" data-gradient-other="0"/
    );
    expect(html).toContain(
      "header.filled{--header-padding-y:0;--header-padding-x:0;--overline-radius:0;--headerContent-radius:0;"
    );
    expect(html).toContain("header:has(.headerContent--gradient){--headerContent-linear-gradient:linear-gradient(90deg,");
    expect(cssBlock(html, ".common-home")).toContain("--headerContent-gradient-start-hex:");

    bp.visualOverrides.header.filled = false;
    bp.visualOverrides.header.home.gradientEnabled = false;
    const plain = compileStorefrontDocument(bp);
    expect(plain).toContain('class="irb-header" data-irb-header');
    expect(plain).not.toContain('headerContent--gradient"');
  });

  it("renderiza #hover_logo só quando há logo de interação e troca o logo no hover e na rolagem", () => {
    const bp = lime();
    bp.visualOverrides.header.home.logo.hoverUrl = "";
    const without = compileStorefrontDocument(bp);
    expect(without).not.toContain('id="hover_logo"');
    expect(without).toContain('id="default_logo" src="https://cdn.example.com/logo.png"');

    bp.visualOverrides.header.home.logo.hoverUrl = "https://cdn.example.com/logo-hover.png";
    bp.visualOverrides.header.otherPages.logo.url = "https://cdn.example.com/logo-outras.png";
    const html = compileStorefrontDocument(bp);
    expect(html).toContain('<img id="hover_logo" src="https://cdn.example.com/logo-hover.png"');
    expect(html).toContain('data-logo-other="https://cdn.example.com/logo-outras.png"');
    expect(html).toContain(".headerContent:hover:has(#hover_logo) #default_logo{display:none}");
    expect(html).toContain("body.scrolled .headerContent:has(#hover_logo) #hover_logo{display:block}");
    expect(html).toContain(".headerContent:has(.dropdown-active):has(#hover_logo) #default_logo");
  });

  it("aplica a posição por escopo e o runtime de rolagem, drawer, conta, busca e set-page", () => {
    const html = compileStorefrontDocument(lime());
    expect(html).toContain(".common-home header.irb-header{position:var(--header-position,fixed)");
    expect(html).toContain("body:not(.common-home) header.irb-header{position:var(--header-position,sticky)");
    expect(html).toContain("body.scrolled.scroll-up header.irb-header{transform:translateY(0)}");
    expect(html).toContain("document.body.classList.toggle('scrolled', y > 0);");
    expect(html).toContain("drawer.setAttribute('open', '');");
    expect(html).toContain("accountWrapEl.classList.toggle('dropdown-active', open);");
    expect(html).toContain("searchMarker.classList.toggle('show', open);");
    expect(html).toContain("msg.type !== 'irb-studio:set-page'");
    expect(html).toContain("product: ['page-product']");
  });

  it("não aplica estilo do cabeçalho a um <header> de seção HTML customizada", () => {
    const html = compileStorefrontDocument(lime());
    const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>")).replace(/\/\*[\s\S]*?\*\//g, "");
    // Todo seletor com o elemento header precisa da classe irb-header
    const bare = css.match(/(^|[\s,{}>~+(])header(?![\w.-]|\.irb-header)/g) ?? [];
    expect(bare).toEqual([]);
    const unscoped = css.match(/(^|[\s,{}>~+(])header(?=[\s{:>.\[,])(?!\.irb-header)/g) ?? [];
    expect(unscoped).toEqual([]);
    expect(css).toContain("header.irb-header .btn{");
    expect(css).toContain("header.irb-header .drawer{");
    expect(css).toContain("body.scrolled header.irb-header{");
  });

  it("zera o blur do cabeçalho quando o fundo do menu é transparente", () => {
    const bp = lime();
    bp.visualOverrides.header.home.menu.opacity = 0;
    bp.visualOverrides.header.home.menu.blurPx = 30;
    bp.visualOverrides.header.otherPages.menu.opacity = 0.5;
    bp.visualOverrides.header.otherPages.menu.blurPx = 30;
    const html = compileStorefrontDocument(bp);
    expect(cssBlock(html, ".common-home")).toContain("--header-background-blur: 0px;");
    expect(cssBlock(html, "body:not(.common-home)")).toContain("--header-background-blur: 30px;");
  });

  it("não emite a cor de fundo secundária (efeito no LIME não confirmado)", () => {
    const bp = lime();
    bp.visualOverrides.header.home.menu.backgroundSecondary = "#ff0000";
    const html = compileStorefrontDocument(bp);
    expect(html).not.toContain("--headerContent-before-background");
    const labels = compileIrrobaExport(bp)
      .themeVisualChecklist.flatMap((s) => s.controls.map((c) => c.label))
      .join("\n");
    expect(labels).not.toContain("headerContent-before-background");
  });

  it("subcategorias usam a própria cor também no hover", () => {
    const html = compileStorefrontDocument(lime());
    expect(html).toMatch(
      /\.categoriesList--sub a\{[^}]*--categoryLink-foreground-hover:var\(--subcategory-foreground,currentColor\)/
    );
  });

  it("com 14 categorias, o ul de 1º nível quebra com overflow visível e o runtime esconde o excesso (desktop)", () => {
    const bp = lime();
    bp.sections.categories = Array.from({ length: 14 }, (_, i) => ({
      ...bp.sections.categories[0],
      label: `Categoria longa ${i + 1}`,
      children: i === 13 ? [{ label: "Filha", href: "#" }] : [],
    }));
    const html = compileStorefrontDocument(bp);
    const nav = html.slice(html.indexOf('<ul class="categoriesList nav'), html.indexOf("</ul>\n", html.indexOf('<ul class="categoriesList nav')));
    expect(nav.match(/categoriesList__item nav-item/g)).toHaveLength(14);
    const desktop = html.slice(html.indexOf("/* ===== Cabeçalho LIME: desktop ===== */"));
    expect(desktop).toContain("section .categoriesList.nav{min-width:0;overflow:visible}");
    expect(desktop).not.toContain("overflow-x:clip");
    // flex-wrap e altura de 40px como no LIME
    expect(desktop).toMatch(/section \.categoriesList\{[^}]*flex-wrap:wrap;[^}]*height:40px;/);
    expect(desktop).toContain("section .categoriesList.nav>.categoriesList__item[hidden]{display:none!important}");
    expect(desktop).toMatch(/\.headerContent_categories,[^{]*\{min-width:0\}/);
    expect(desktop).toContain("section .categoriesList .categoriesList__item{flex-shrink:0;");
    // Runtime: esconde quem cai fora da primeira linha, só a partir de 1024px, com debounce no resize
    expect(html).toContain("(function fitCategoryRow()");
    expect(html).toContain("if (el.offsetTop > firstTop) el.hidden = true;");
    expect(html).toContain("window.matchMedia('(min-width: 1024px)').matches");
    expect(html).toContain("window.addEventListener('resize', schedule);");
    // O dropdown continua absoluto abaixo da linha
    expect(desktop).toMatch(/\.categoriesList--sub\{[^}]*position:absolute;top:100%/);
    // Centralizado por padrão; perto das bordas o runtime grava --sub-shift no li (8px de folga)
    expect(desktop).toMatch(/\.categoriesList--sub\{[^}]*left:calc\(50% \+ var\(--sub-shift,0px\)\)/);
    expect(html).toContain("function fitSubmenu(li)");
    expect(html).toContain("li.style.setProperty('--sub-shift', shift + 'px');");
    expect(html).toContain("li.addEventListener('focusin', () => fitSubmenu(li));");
  });

  it("drawer mobile: 85% da janela e raio do tema (0 com radius-none)", () => {
    const bp = lime();
    bp.theme.radius = "none";
    const html = compileStorefrontDocument(bp);
    const rule = html.match(/header\.irb-header \.drawer section\{[^}]*\}/)?.[0] ?? "";
    expect(rule).toContain("max-width:85vw;");
    expect(rule).not.toContain("90vw");
    expect(rule).toContain("border-radius:var(--drawer-radius,min(var(--default-radius,1rem),var(--radius-2xl,1rem)));");
    expect(cssBlock(html, "header.irb-header")).toContain("--default-radius: 0px;");
  });

  it("emite a tipografia do tema (títulos e textos) e aplica nos títulos das seções", () => {
    const bp = lime();
    bp.theme.typography = {
      title: { sizePx: 32, transform: "uppercase", align: "center", bold: false, italic: true, underline: true },
      text: { sizePx: 16, transform: "capitalize", align: "right", bold: true, italic: false, underline: false },
    };
    const html = compileStorefrontDocument(bp);
    const root = cssBlock(html, ":root");
    for (const decl of [
      "--title-font-size: 32px;",
      "--title-text-transform: uppercase;",
      "--title-text-align: center;",
      "--title-font-weight: 400;",
      "--title-font-style: italic;",
      "--title-text-decoration: underline;",
      "--text-font-size: 16px;",
      "--text-text-transform: capitalize;",
      "--text-text-align: right;",
      "--text-font-weight: 700;",
      "--text-font-style: normal;",
      "--text-text-decoration: none;",
    ]) {
      expect(root).toContain(decl);
    }
    expect(html).toMatch(/\.productList__title \{[^}]*font-size: var\(--title-font-size, 24px\)/);
    expect(html).toMatch(/\.productList__subtitle \{[^}]*font-size: var\(--text-font-size, 14px\)/);

    // Valor fora da lista não entra no CSS
    (bp.theme.typography.title as { transform: string }).transform = "uppercase;}body{display:none";
    (bp.theme.typography.title as { sizePx: number }).sizePx = 999;
    const bad = cssBlock(compileStorefrontDocument(bp), ":root");
    expect(bad).toContain("--title-text-transform: none;");
    expect(bad).toContain("--title-font-size: 24px;");

    const settings = compileIrrobaExport(bp).limeSettings.map((s) => s.field).join("\n");
    for (const field of [
      "title-font-size",
      "title-transform",
      "title-align",
      "title-font-weight",
      "title-font-style",
      "title-decoration",
      "text-font-size",
      "text-transform",
      "text-align",
      "text-font-weight",
      "text-font-style",
      "text-decoration",
    ]) {
      expect(settings).toContain(`(typography_data[${field}])`);
    }
  });

  it("alinhamento dos títulos: o do tema é o padrão; o da seção só vale quando difere do default do schema", () => {
    const bp = lime();
    bp.theme.typography = {
      ...bp.theme.typography,
      title: { ...bp.theme.typography.title, align: "right" },
      text: { ...bp.theme.typography.text, align: "right" },
    };
    expect(bp.visualOverrides.productCard.titleAlign).toBe(PRODUCT_CARD_DEFAULTS.titleAlign);
    const html = compileStorefrontDocument(bp);
    expect(cssBlock(html, ":root")).toContain("--title-text-align: right;");
    const headers = html.match(/<div class="productList__header"[^>]*>/g) ?? [];
    // Listas de produtos sem inline: título e subtítulo seguem --title-text-align do tema (padrão center)
    const productHeaders = headers.filter((h) => !h.includes("--productList-title-align:center;"));
    expect(productHeaders.length).toBeGreaterThan(0);
    for (const h of productHeaders) expect(h).toBe('<div class="productList__header">');
    expect(html).toMatch(
      /\.productList__title \{[^}]*text-align: var\(--productList-title-align, var\(--title-text-align, center\)\)/
    );
    expect(html).toMatch(
      /\.productList__subtitle \{[^}]*text-align: var\(--productList-title-align, var\(--title-text-align, center\)\)/
    );
    // Depoimentos continuam centralizados de propósito
    expect(html).toContain('<div class="productList__header" style="text-align:center;--productList-title-align:center;">');

    // Valor da seção diferente do default: sobrepõe o tema
    bp.visualOverrides.productCard.titleAlign = "left";
    expect(compileStorefrontDocument(bp)).toContain(
      '<div class="productList__header" style="text-align:left;--productList-title-align:left">'
    );
    // Valor fora da lista não entra no HTML
    (bp.visualOverrides.productCard as { titleAlign: string }).titleAlign = 'left"><script>x</script>';
    expect(compileStorefrontDocument(bp)).not.toContain('left"><script>x</script>');
  });

  it("pede o eixo itálico em 400 e 700 (negrito itálico) nas fontes do Google", () => {
    const html = compileStorefrontDocument(lime());
    const href = html.match(/fonts\.googleapis\.com\/css2\?([^"]+)"/)?.[1] ?? "";
    expect(href).toContain(":ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700");
  });

  it("exporta os campos do cabeçalho e da tarja com os nomes LIME", () => {
    const exported = compileIrrobaExport(lime());
    const labels = exported.themeVisualChecklist.flatMap((s) => s.controls.map((c) => c.label)).join("\n");
    for (const field of [
      "header-position",
      "config_header_filled",
      "headerContent-background",
      "headerContent-btn-background-hover",
      "mobileHeaderIcon-foreground-hover",
      "categoryLink-text-transform",
      "subcategory-background",
      "logo-filter",
      "header-layout",
      "overline-background",
      "overline-font-size",
    ]) {
      expect(labels).toContain(`(${field})`);
    }
    const sections = exported.themeVisualChecklist.map((s) => s.section);
    expect(sections).toContain("Cabeçalho: Página inicial (#headerEditor)");
    expect(sections).toContain("Cabeçalho: demais páginas (#headerEditor)");
  });
});
