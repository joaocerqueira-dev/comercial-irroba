// Pacote de exportação para o painel Irroba (checklists, blocos HTML, CSS) e CSV de produtos.
import { inferShowcaseSource } from "@/lib/catalog-source";
import { compileRichHtmlBlock } from "../rich-html";
import { escapeAttr, escapeCssComment, escapeCsvCell, sanitizeCssColor, sanitizeUrl } from "../sanitize";
import { CONTAINER_WIDTH_PX } from "@/lib/layout-patterns";
import {
  getNormalizedSectionLayout,
  type CompiledExport,
  type HeaderScopeStyle,
  type HtmlBlockExport,
  type StoreBlueprint,
} from "@/lib/types/blueprint";
import { RADIUS_MAP } from "./helpers";
import {
  buildCustomEditorialSplitHtml,
  buildCustomGalleryBlockHtml,
  buildEditorialGalleryHtmlBlock,
  buildEditorialLookbookHtmlBlock,
} from "./html-blocks";
import { buildVariantExport } from "./variant-export";

const HEADER_POSITION_LABELS: Record<HeaderScopeStyle["position"], string> = {
  relative: "Padrão",
  sticky: "Fixo ao rolar",
  fixed: "Fixo na tela (sobrepõe conteúdo)",
};

const HEADER_LAYOUT_LABELS: Record<StoreBlueprint["theme"]["headerLayout"], string> = {
  "layout-1": "Layout 1: logotipo à esquerda e categorias ao centro",
  "layout-2": "Layout 2: logotipo à esquerda e categorias abaixo",
  "layout-3": "Layout 3: logotipo centralizado e categorias abaixo",
};

type ChecklistControl = { label: string; value: string };

/** Rótulo do painel com o nome do campo LIME entre parênteses (tabela A.5 do contrato). */
function limeControl(label: string, field: string, value: string): ChecklistControl {
  return { label: `${label} (${field})`, value };
}

const yesNo = (v: boolean) => (v ? "Sim" : "Não");
const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;

/** Controles de um escopo do cabeçalho (seções 1 a 9 do painel "Cabeçalho"). */
function headerScopeControls(s: HeaderScopeStyle, isHome: boolean): ChecklistControl[] {
  const logoField = isHome ? "config_logo_home" : "config_logo_other_pages";
  const hoverLogoField = isHome ? "config_hover_logo_home" : "config_hover_logo_other_pages";
  return [
    limeControl("Posicionamento", "header-position", HEADER_POSITION_LABELS[s.position] ?? s.position),
    limeControl("Ocultar cabeçalho ao rolar", "header-hide-on-scroll", yesNo(s.hideOnScroll)),
    limeControl("Aplicar transição de cores", "config_header_gradient_enabled", yesNo(s.gradientEnabled)),
    limeControl("Cor de fundo", "headerContent-background", s.menu.background),
    limeControl("Transparência", "headerContent-background-opacity", pct(s.menu.opacity)),
    ...(s.gradientEnabled
      ? [
          limeControl("Cor inicial do gradiente", "headerContent-gradient-start", s.menu.gradientStart),
          limeControl("Cor final do gradiente", "headerContent-gradient-end", s.menu.gradientEnd),
        ]
      : []),
    limeControl("Desfoque", "header-background-blur", `${s.menu.blurPx}px`),
    limeControl("Cor de fundo na interação", "headerContent-background-hover", s.menuHover.background),
    limeControl("Opacidade na interação", "headerContent-background-hover-opacity", pct(s.menuHover.opacity)),
    limeControl("Botões: cor de fundo", "headerContent-btn-background", `${s.buttons.background} · ${pct(s.buttons.opacity)}`),
    limeControl("Botões: cor do texto", "headerContent-btn-foreground", s.buttons.foreground),
    limeControl("Botões: cor da busca", "search-foreground", s.buttons.searchForeground),
    limeControl(
      "Botões na interação: cor de fundo",
      "headerContent-btn-background-hover",
      `${s.buttonsHover.background} · ${pct(s.buttonsHover.opacity)}`
    ),
    limeControl("Botões na interação: cor do texto", "headerContent-btn-foreground-hover", s.buttonsHover.foreground),
    limeControl("Botões na interação: cor da busca", "search-foreground-hover", s.buttonsHover.searchForeground),
    limeControl(
      "Ícones no mobile: cor de fundo",
      "mobileHeaderIcon-background",
      `${s.mobileIcons.background} · ${pct(s.mobileIcons.opacity)}`
    ),
    limeControl("Ícones no mobile: cor dos ícones", "mobileHeaderIcon-foreground", s.mobileIcons.foreground),
    limeControl(
      "Ícones no mobile: cor de fundo ao tocar",
      "mobileHeaderIcon-background-hover",
      `${s.mobileIcons.backgroundHover} · ${pct(s.mobileIcons.opacityHover)}`
    ),
    limeControl("Ícones no mobile: cor dos ícones ao tocar", "mobileHeaderIcon-foreground-hover", s.mobileIcons.foregroundHover),
    limeControl("Categorias: cor do texto", "categoryLink-foreground", s.categoryLink.foreground),
    limeControl("Categorias: cor do texto (interação)", "categoryLink-foreground-hover", s.categoryLink.foregroundHover),
    limeControl("Categorias: tamanho da fonte", "categoryLink-font-size", `${s.categoryLink.fontSize}px`),
    limeControl("Categorias: decoração", "categoryLink-text-decoration", s.categoryLink.decoration),
    limeControl("Categorias: formato de texto", "categoryLink-text-transform", s.categoryLink.transform),
    limeControl("Categorias: alinhamento", "categoryLink-align", s.categoryLink.align),
    limeControl(
      "Subcategorias: cor de fundo",
      "subcategory-background",
      `${s.subcategory.background} · ${pct(s.subcategory.opacity)}`
    ),
    limeControl("Subcategorias: desfoque", "subcategory-background-blur", `${s.subcategory.blurPx}px`),
    limeControl("Subcategorias: cor do texto", "subcategory-foreground", s.subcategory.foreground),
    limeControl("Subcategorias: tamanho da fonte", "subcategory-font-size", `${s.subcategory.fontSize}px`),
    limeControl("Subcategorias: decoração", "subcategory-text-decoration", s.subcategory.decoration),
    limeControl("Subcategorias: formato de texto", "subcategory-text-transform", s.subcategory.transform),
    limeControl("Subcategorias: alinhamento", "subcategory-align", s.subcategory.align),
    limeControl("Subcategorias: negrito", "subcategory-font-weight", yesNo(s.subcategory.bold)),
    limeControl("Subcategorias: itálico", "subcategory-font-style", yesNo(s.subcategory.italic)),
    limeControl("Logotipo: efeito na interação", "logo-filter", s.logo.hoverFilter),
    ...(s.logo.url ? [limeControl("Logotipo", logoField, s.logo.url)] : []),
    ...(s.logo.hoverUrl ? [limeControl("Logotipo na interação", hoverLogoField, s.logo.hoverUrl)] : []),
  ];
}

/** Tarja (overline) e cabeçalho por escopo, com os nomes de campo do editor LIME. */
function limeOverlineAndHeaderChecklist(bp: StoreBlueprint): CompiledExport["themeVisualChecklist"] {
  const a = bp.visualOverrides.announcement;
  const h = bp.visualOverrides.header;
  const size = h.logoSize;
  const sizeValue = (w: number, hgt: number) => (w > 0 || hgt > 0 ? `${w || "auto"} × ${hgt || "auto"} px` : "Automático");
  return [
    {
      section: "Tarja informativa / Overline (#overlineEditor)",
      controls: [
        limeControl("Cor de fundo", "overline-background", `${a.background} · ${pct(a.opacity ?? 1)}`),
        limeControl("Cor do texto", "overline-foreground", a.foreground),
        limeControl(
          "Arredondamento",
          "overline-radius",
          h.filled ? "0px (cabeçalho expandido)" : a.radiusPx === null || a.radiusPx === undefined ? "Padrão do tema" : `${a.radiusPx}px`
        ),
        limeControl("Tamanho da fonte", "overline-font-size", `${a.fontSizePx ?? 14}px`),
        limeControl("Formato de texto", "overline-text-transform", a.transform ?? "none"),
        limeControl("Decoração", "overline-text-decoration", a.decoration ?? "none"),
        limeControl("Negrito", "overline-font-weight", yesNo(a.bold === true)),
        limeControl("Itálico", "overline-font-style", yesNo(a.italic === true)),
        ...(a.messages && a.messages.length > 1
          ? [
              {
                label: "Mensagens em rotação",
                value: `${a.messages.length} mensagens (${a.intervalSeconds ?? 4}s cada)`,
              },
            ]
          : []),
      ],
    },
    {
      section: "Cabeçalho: configurações compartilhadas (#headerEditor)",
      controls: [
        limeControl("Layout do cabeçalho", "header-layout", HEADER_LAYOUT_LABELS[bp.theme.headerLayout] ?? bp.theme.headerLayout),
        limeControl("Expandir cabeçalho", "config_header_filled", yesNo(h.filled)),
        limeControl(
          "Largura / Altura do logo",
          "config_image_logo_width / config_image_logo_height",
          sizeValue(size.widthPx, size.heightPx)
        ),
        limeControl(
          "Largura / Altura do logo no mobile",
          "config_image_mobile_logo_width / config_image_mobile_logo_height",
          sizeValue(size.mobileWidthPx, size.mobileHeightPx)
        ),
      ],
    },
    { section: "Cabeçalho: Página inicial (#headerEditor)", controls: headerScopeControls(h.home, true) },
    { section: "Cabeçalho: demais páginas (#headerEditor)", controls: headerScopeControls(h.otherPages, false) },
  ];
}

const TYPOGRAPHY_TRANSFORM_LABELS: Record<string, string> = {
  none: "Normal",
  uppercase: "Maiúsculas",
  lowercase: "Minúsculas",
  capitalize: "Primeira letra maiúscula",
};
const TYPOGRAPHY_ALIGN_LABELS: Record<string, string> = { left: "Esquerda", center: "Centro", right: "Direita" };

/** Tipografia (tela Configurações) com os nomes LIME `typography_data[title-*]` / `[text-*]`. */
function typographySettings(bp: StoreBlueprint): CompiledExport["limeSettings"] {
  const groups = [
    { prefix: "title", label: "Títulos", g: bp.theme.typography?.title },
    { prefix: "text", label: "Textos", g: bp.theme.typography?.text },
  ] as const;
  return groups.flatMap(({ prefix, label, g }) => {
    if (!g) return [];
    const field = (name: string, title: string) => `${label}: ${title} (typography_data[${prefix}-${name}])`;
    return [
      { section: "Fonte", field: field("font-size", "Tamanho"), value: `${g.sizePx}px` },
      {
        section: "Fonte",
        field: field("transform", "Formato"),
        value: TYPOGRAPHY_TRANSFORM_LABELS[g.transform] ?? g.transform,
      },
      { section: "Fonte", field: field("align", "Alinhamento"), value: TYPOGRAPHY_ALIGN_LABELS[g.align] ?? g.align },
      { section: "Fonte", field: field("font-weight", "Negrito"), value: yesNo(g.bold) },
      { section: "Fonte", field: field("font-style", "Itálico"), value: yesNo(g.italic) },
      { section: "Fonte", field: field("decoration", "Sublinhado"), value: g.underline ? "Sublinhado" : "Nenhuma" },
    ];
  });
}

export function compileIrrobaExport(bp: StoreBlueprint): CompiledExport {
  const radiusInfo = RADIUS_MAP[bp.theme.radius];
  // Conteúdo HTML reservado exclusivamente para seções editoriais sofisticadas e seções HTML customizadas
  const htmlBlocks: HtmlBlockExport[] = [buildEditorialGalleryHtmlBlock(bp), buildEditorialLookbookHtmlBlock(bp)];
  // Variantes sem módulo nativo no LIME viram Conteúdo HTML e tiram o módulo nativo do checklist.
  const variantExport = buildVariantExport(bp);
  htmlBlocks.push(...variantExport.htmlBlocks);
  const replaced = variantExport.replaced;

  const limeSettings: CompiledExport["limeSettings"] = [
    { section: "Tema Base", field: "Layout Base", value: "LIME (Código 940001)" },
    { section: "Paleta de cores", field: "Cor primária", value: bp.theme.primaryBackground },
    { section: "Paleta de cores", field: "Texto sobre a cor primária", value: bp.theme.primaryForeground },
    { section: "Paleta de cores", field: "Cor secundária", value: bp.theme.secondaryBackground },
    {
      section: "Paleta de cores",
      field: "Texto sobre a cor secundária",
      value: bp.theme.secondaryForeground,
    },
    { section: "Paleta de cores", field: "Cor neutra", value: bp.theme.neutralBackground },
    { section: "Paleta de cores", field: "Texto sobre a cor neutra", value: bp.theme.neutralForeground },
    { section: "Paleta de cores", field: "Fundo padrão", value: bp.theme.bodyBackground },
    { section: "Paleta de cores", field: "Texto sobre o fundo padrão", value: bp.theme.bodyForeground },
    { section: "Fonte", field: "Fonte dos Títulos", value: bp.theme.headingFont },
    { section: "Fonte", field: "Fonte do Corpo", value: bp.theme.bodyFont },
    ...typographySettings(bp),
    { section: "Arredondamento", field: "Estilo (border-radius)", value: radiusInfo.label },
    {
      section: "Botões",
      field: "Botão Primário: Fundo / Texto (btn-primary-background / btn-primary-color)",
      value: `${bp.theme.btnPrimaryBackground} / ${bp.theme.btnPrimaryColor}`,
    },
    {
      section: "Botões",
      field: "Botão Secundário: Fundo / Texto / Outline (btn-secondary-background / btn-secondary-color / btn-secondary-outline)",
      value: `${bp.theme.btnSecondaryBackground} / ${bp.theme.btnSecondaryColor} / ${
        bp.theme.btnSecondaryOutline ? "Outline Sim" : "Sólido"
      }`,
    },
    { section: "Cabeçalho", field: "Estrutura (header-layout)", value: bp.theme.headerLayout.toUpperCase() },
  ];

  const themeVisualChecklist: CompiledExport["themeVisualChecklist"] = [
    ...limeOverlineAndHeaderChecklist(bp),
    {
      section: "Banner (#banner_v2Editor)",
      controls: [
        {
          label: "Largura",
          value: bp.visualOverrides.banner.customWidthPx
            ? `${bp.visualOverrides.banner.customWidthPx}px`
            : bp.visualOverrides.banner.width === "full"
              ? "Largura Total"
              : `Padrão do site (${CONTAINER_WIDTH_PX}px)`,
        },
        ...(bp.visualOverrides.banner.heightPx
          ? [{ label: "Altura de exibição", value: `${bp.visualOverrides.banner.heightPx}px` }]
          : []),
      ],
    },
    {
      section: "Tarja Informativa (#bannerTarjaEditor)",
      controls: [
        {
          label: "Cor de fundo",
          value: bp.sections.benefitsBanner?.backgroundColor ?? bp.theme.neutralBackground,
        },
        {
          label: "Cor do texto",
          value: bp.sections.benefitsBanner?.textColor ?? bp.theme.neutralForeground,
        },
      ],
    },
    {
      section: "Lista de Produtos (#productListEditor)",
      controls: [
        {
          label: "Largura da lista",
          value:
            bp.visualOverrides.productCard.listWidth === "full"
              ? "Largura Total"
              : `Padrão do site (${CONTAINER_WIDTH_PX}px)`,
        },
        { label: "Alinhamento do título", value: bp.visualOverrides.productCard.titleAlign },
        { label: "Espaçamento horizontal card", value: `${bp.visualOverrides.productCard.paddingX}px` },
        {
          label: "Botão Comprar (Fundo / Texto)",
          value: `${bp.visualOverrides.productCard.buyBtnBackground} / ${bp.visualOverrides.productCard.buyBtnForeground}`,
        },
      ],
    },
    {
      section: "Rodapé (#footerInformationEditor & #footerLegalEditor)",
      controls: [
        {
          label: "Estrutura padrão LIME",
          value: "Layout 1 · 4 colunas (Redes, Institucional, Minha Conta, Atendimento) + 3 selos",
        },
        {
          label: "Largura informações",
          value:
            bp.visualOverrides.footer.width === "full"
              ? "Largura Total"
              : `Padrão do site (${CONTAINER_WIDTH_PX}px)`,
        },
        {
          label: "Rodapé (Fundo / Texto)",
          value: `${bp.visualOverrides.footer.background} / ${bp.visualOverrides.footer.foreground}`,
        },
        {
          label: "Faixa legal (Fundo / Texto)",
          value: `${bp.visualOverrides.footer.legalBackground} / ${bp.visualOverrides.footer.legalForeground}`,
        },
      ],
    },
    {
      section: "Descrição do Produto (#pageProductEditor)",
      controls: [
        {
          label: "Orientação da galeria",
          value: bp.visualOverrides.pageProduct.galleryOrientation === "vertical" ? "Vertical" : "Horizontal",
        },
        { label: "Título do botão de compra", value: bp.visualOverrides.pageProduct.buyButtonText },
      ],
    },
  ];

  const bannerModulesChecklist: CompiledExport["bannerModulesChecklist"] = [
    ...(replaced.has("hero") ? [] : bp.sections.heroSlides ?? [])
      .filter((s) => s.enabled)
      .map((s, idx) => ({
        slotName: `Banner Principal — Slide ${idx + 1}`,
        bannerType: "Carrossel" as const,
        moduleType: "Personalizar Loja > Banners (Banner Versão 2)",
        recommendedSize: "1920×1080 (Desktop) / 900×1500 (Mobile)",
        imageUrl: s.imageUrl,
        notes:
          s.mode === "artwork"
            ? "Tipo: Carrossel. Subir imagem original em 'Lista de banners para desktop' e versão vertical no Mobile."
            : `Tipo: Carrossel. Incluir arte com texto "${s.headline}" e CTA "${s.ctaText}" (Banner V2 não sobrepõe texto nativamente).`,
      })),
    ...(bp.sections.slimBanner?.enabled && !replaced.has("slimBanner")
      ? [
          {
            slotName: "Banner Slim Promocional (Faixa Horizontal)",
            bannerType: "Grade" as const,
            moduleType: "Personalizar Loja > Banners (Banner Versão 2)",
            recommendedSize: "1920×220 (Desktop) / 900×280 (Mobile)",
            imageUrl: bp.sections.slimBanner.imageUrl || "(Usar arte horizontal da campanha)",
            notes:
              bp.sections.slimBanner.mode === "image" && bp.sections.slimBanner.imageUrl
                ? "Tipo: Grade (1 coluna). Posicionar acima da 1ª Lista de Produtos."
                : `Criar peça horizontal com texto "${bp.sections.slimBanner.headline}" e subir em Personalizar Loja > Banners (Grade 1 coluna).`,
          },
        ]
      : []),
    ...(bp.sections.secondaryBanner?.enabled && bp.sections.secondaryBanner.imageUrl && !replaced.has("secondaryBanner")
      ? [
          {
            slotName: "Banner Secundário de Campanha",
            bannerType: "Grade" as const,
            moduleType: "Personalizar Loja > Banners (Banner Versão 2)",
            recommendedSize: "1920×650 (Desktop) / 900×900 (Mobile)",
            imageUrl: bp.sections.secondaryBanner.imageUrl,
            notes:
              bp.sections.secondaryBanner.mode === "artwork"
                ? "Tipo: Grade (1 coluna). Posicionar entre a 1ª e 2ª Lista de Produtos."
                : `Tipo: Grade. Banner de campanha com título "${bp.sections.secondaryBanner.headline}" e link para coleção.`,
          },
        ]
      : []),
  ];

  const benefitsCfg = bp.sections.benefitsBanner;
  const isSiteBenefits = benefitsCfg?.mode === "site-images" && (benefitsCfg.siteImageUrls?.length ?? 0) > 0;

  const tarjaChecklist: CompiledExport["tarjaChecklist"] = {
    moduleName: "Personalizar Loja > Tarja Informativa (Exclusivo Tema LIME)",
    itemLayout: isSiteBenefits ? "Apenas Imagem" : "Horizontal",
    visibleDesktop: isSiteBenefits ? Math.min(6, benefitsCfg.siteImageUrls.length) : 4,
    visibleTablet: 2,
    visibleMobile: 1,
    items: isSiteBenefits
      ? benefitsCfg.siteImageUrls.slice(0, 6).map((url, idx) => ({
          title: `Benefício ${idx + 1}`,
          description: "Arte original extraída do site",
          imageUrl: url,
        }))
      : bp.sections.benefits.slice(0, 4).map((b) => ({
          title: b.title,
          description: b.subtitle,
        })),
    notes: replaced.has("tarja")
      ? "Não usar a Tarja Informativa nativa: o estilo escolhido sai no bloco de Conteúdo HTML \"Tarja de Benefícios\" (veja Blocos HTML)."
      : isSiteBenefits
      ? "Selecionar 'Layout do Item: Apenas Imagem' e subir as artes originais na ordem abaixo. Ativar slider no Mobile."
      : "Selecionar 'Layout do Item: Horizontal' e cadastrar os 4 itens (Título + Descrição + ícone PNG). Se preferir faixa única, baixe a arte PNG gerada no Studio e use em 'Banner Versão 2'.",
  };

  const productListsChecklist: CompiledExport["productListsChecklist"] = bp.sections.showcases.map((sc) => ({
    title: sc.title,
    sourceType: inferShowcaseSource(sc.title, sc.subtitle),
    displayMode: "Carrossel" as const,
    desktopItems: 4,
    mobileItems: 1.2,
    titleAlign: bp.visualOverrides.productCard.titleAlign,
    limit: Math.max(8, sc.productIds.length),
  }));

  // Exportar seções customizadas ativas para os módulos correspondentes na Irroba
  const customSectionsList = bp.sections.customSections ?? [];
  if (customSectionsList.length > 0) {
    const customMap = new Map(customSectionsList.map((cs) => [cs.id, cs]));
    const normalizedLayout = getNormalizedSectionLayout(bp.sections.layout, customSectionsList);
    for (const cfg of normalizedLayout) {
      if (!cfg.enabled || !cfg.isCustom) continue;
      const sec = customMap.get(cfg.id);
      if (!sec) continue;

      if (sec.kind === "html") {
        htmlBlocks.push({
          id: sec.id,
          name: sec.title,
          moduleTitle: `Conteúdo HTML · ${sec.title}`,
          recommendedWidth: sec.width === "full" ? "Largura Total" : "Padrão do site (1280px)",
          placementNote:
            "Seção HTML com CSS e animações. Cole em Mostrar códigos (</>) do SunEditor no módulo Conteúdo HTML.",
          html: `<div id="${escapeAttr(sec.id)}">${compileRichHtmlBlock(sec.html, sec.id)}</div>`,
        });
      } else if (sec.kind === "gallery") {
        const galleryHtml = buildCustomGalleryBlockHtml(sec, bp);
        if (galleryHtml) {
          htmlBlocks.push({
            id: sec.id,
            name: sec.title,
            moduleTitle: `Conteúdo HTML · ${sec.title}`,
            recommendedWidth: "Padrão do site (1280px)",
            placementNote: "Galeria de cards responsiva 100% CSS inline compatível com SunEditor.",
            html: galleryHtml,
          });
        }
      } else if (sec.kind === "editorialSplit") {
        htmlBlocks.push({
          id: sec.id,
          name: sec.title,
          moduleTitle: `Conteúdo HTML · ${sec.title}`,
          recommendedWidth: "Largura Total",
          placementNote: "Bloco editorial (Texto + Imagem) 100% CSS inline compatível com SunEditor.",
          html: buildCustomEditorialSplitHtml(sec, bp),
        });
      } else if (sec.kind === "banner") {
        bannerModulesChecklist.push({
          slotName: sec.title,
          bannerType: "Grade",
          moduleType: "Personalizar Loja > Banners (Banner Versão 2)",
          recommendedSize: "1920×650 (Desktop) / 900×900 (Mobile)",
          imageUrl: sec.imageUrl || "(Definir imagem do banner)",
          notes:
            sec.mode === "artwork"
              ? `Tipo: Grade (1 coluna). Posicionar conforme ordem definida na página inicial.`
              : `Tipo: Grade. Banner editorial com título "${sec.headline}" e CTA "${sec.ctaText}".`,
        });
      } else if (sec.kind === "slimBanner") {
        bannerModulesChecklist.push({
          slotName: sec.title,
          bannerType: "Grade",
          moduleType: "Personalizar Loja > Banners (Banner Versão 2)",
          recommendedSize: "1920×220 (Desktop) / 900×280 (Mobile)",
          imageUrl: sec.imageUrl || "(Usar arte horizontal da campanha)",
          notes:
            sec.mode === "image" && sec.imageUrl
              ? "Tipo: Grade (1 coluna). Faixa horizontal promocional."
              : `Criar peça horizontal com texto "${sec.headline}" e subir em Personalizar Loja > Banners.`,
        });
      } else if (sec.kind === "showcase") {
        productListsChecklist.push({
          title: sec.title,
          sourceType: sec.categoryFilter
            ? `Categoria: ${sec.categoryFilter}`
            : inferShowcaseSource(sec.title, sec.subtitle),
          displayMode: "Carrossel",
          desktopItems: 4,
          mobileItems: 1.2,
          titleAlign: bp.visualOverrides.productCard.titleAlign,
          limit: sec.limit,
        });
      }
    }
  }

  const customCss = `/* CSS Personalizado — Tema LIME (${escapeCssComment(bp.brand.name)}) */
/* Cole em: Editar tema > Código > CSS Personalizado */
.product.product-grid {
  transition: transform 0.22s ease, box-shadow 0.22s ease;
  border-radius: ${radiusInfo.css};
}
.product.product-grid:hover {
  transform: translateY(-4px);
  box-shadow: 0 12px 24px rgba(0, 0, 0, 0.08);
}
.product-btn {
  font-weight: 600;
  letter-spacing: 0.02em;
  border-radius: ${radiusInfo.css};
  border: 1px solid ${sanitizeCssColor(bp.visualOverrides.productCard.buyBtnBorder, "transparent")};
}
.htmlContent a {
  transition: transform 0.35s ease, opacity 0.25s ease;
}
.htmlContent a:hover img {
  transform: scale(1.04);
}`;

  return {
    limeSettings,
    themeVisualChecklist,
    bannerModulesChecklist,
    tarjaChecklist,
    productListsChecklist,
    htmlBlocks,
    customCss,
  };
}

export function compileProductsCsv(bp: StoreBlueprint): string {
  const header = [
    "Nome",
    "Categoria",
    "Preço",
    "Preço Promocional",
    "URL da Imagem",
    "Parcelamento",
    "Descrição",
  ];
  const rows = bp.products
    .filter((p) => p.visible !== false)
    .map((p) => [
      escapeCsvCell(p.title),
      escapeCsvCell(p.category),
      escapeCsvCell(p.price.toFixed(2).replace(".", ",")),
      escapeCsvCell(p.compareAtPrice ? p.compareAtPrice.toFixed(2).replace(".", ",") : ""),
      escapeCsvCell(sanitizeUrl(p.imageUrl, "")),
      escapeCsvCell(p.installmentsText ?? ""),
      escapeCsvCell(p.description ?? ""),
    ]);
  return "\uFEFF" + [header.join(";"), ...rows.map((r) => r.join(";"))].join("\n");
}
