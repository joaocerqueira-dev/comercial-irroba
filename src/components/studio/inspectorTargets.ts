import type { SectionKey } from "@/lib/types/blueprint";

export type InspectorTargetId =
  | SectionKey
  | "custom-section"
  | "announcement"
  | "header"
  | "header-logo"
  | "header-nav"
  | "header-subcategories"
  | "header-buttons"
  | "product-item"
  | "buy-button"
  | "footer"
  | "footer-legal"
  | "pdp";

export interface InspectorSelection {
  targetId: InspectorTargetId;
  label?: string;
  productId?: string;
  showcaseIdx?: number;
  subIndex?: number;
  customSectionId?: string;
}

export interface InspectorMeta {
  id: InspectorTargetId;
  title: string;
  irrobaRef: string;
  sectionKey?: SectionKey;
}

export const INSPECTOR_META: Record<InspectorTargetId, InspectorMeta> = {
  announcement: {
    id: "announcement",
    title: "Tarja informativa",
    irrobaRef: "Tema LIME · #overlineEditor",
  },
  header: {
    id: "header",
    title: "Cabeçalho",
    irrobaRef: "Tema LIME · #headerEditor",
  },
  "header-logo": {
    id: "header-logo",
    title: "Logotipo",
    irrobaRef: "Cabeçalho · Logotipo",
  },
  "header-nav": {
    id: "header-nav",
    title: "Links das categorias",
    irrobaRef: "Cabeçalho · Links das categorias",
  },
  "header-subcategories": {
    id: "header-subcategories",
    title: "Subcategorias",
    irrobaRef: "Cabeçalho · Subcategorias",
  },
  "header-buttons": {
    id: "header-buttons",
    title: "Botões do cabeçalho",
    irrobaRef: "Cabeçalho · Aparência padrão dos botões",
  },
  hero: {
    id: "hero",
    title: "Banner Principal",
    irrobaRef: "Banner Versão 2 · #banner_v2Editor",
    sectionKey: "hero",
  },
  tarja: {
    id: "tarja",
    title: "Faixa de Benefícios",
    irrobaRef: "Benefícios · #bannerTarjaEditor",
    sectionKey: "tarja",
  },
  editorialGallery: {
    id: "editorialGallery",
    title: "Galeria Editorial",
    irrobaRef: "Conteúdo HTML · Mosaico 3:4",
    sectionKey: "editorialGallery",
  },
  slimBanner: {
    id: "slimBanner",
    title: "Banner Slim Promocional",
    irrobaRef: "Banner Versão 2 · Faixa",
    sectionKey: "slimBanner",
  },
  showcase1: {
    id: "showcase1",
    title: "Vitrine Principal",
    irrobaRef: "Listas de Produtos · #productListEditor",
    sectionKey: "showcase1",
  },
  extraShowcases: {
    id: "extraShowcases",
    title: "Vitrines Adicionais",
    irrobaRef: "Listas de Produtos · #productListEditor",
    sectionKey: "extraShowcases",
  },
  "product-item": {
    id: "product-item",
    title: "Card de Produto",
    irrobaRef: "Catálogo & Lista de Produtos",
  },
  "buy-button": {
    id: "buy-button",
    title: "Botão Comprar",
    irrobaRef: "Cards & PDP · #productListEditor",
  },
  secondaryBanner: {
    id: "secondaryBanner",
    title: "Banner Secundário",
    irrobaRef: "Banner Versão 2 · Campanha",
    sectionKey: "secondaryBanner",
  },
  editorialLookbook: {
    id: "editorialLookbook",
    title: "Lookbook & Manifesto",
    irrobaRef: "Conteúdo HTML · Editorial",
    sectionKey: "editorialLookbook",
  },
  testimonials: {
    id: "testimonials",
    title: "Avaliações de Clientes",
    irrobaRef: "Módulo de Avaliações",
    sectionKey: "testimonials",
  },
  newsletter: {
    id: "newsletter",
    title: "Newsletter",
    irrobaRef: "Captura de E-mails",
    sectionKey: "newsletter",
  },
  footer: {
    id: "footer",
    title: "Rodapé — Informações",
    irrobaRef: "Rodapé · #footerInformationEditor",
  },
  "footer-legal": {
    id: "footer-legal",
    title: "Rodapé — Faixa Legal",
    irrobaRef: "Direitos & CNPJ · #footerLegalEditor",
  },
  pdp: {
    id: "pdp",
    title: "Página de Produto (PDP)",
    irrobaRef: "Descrição do Produto · #pageProductEditor",
  },
  "custom-section": {
    id: "custom-section",
    title: "Seção Personalizada",
    irrobaRef: "Construtor Dinâmico · HomePage",
  },
};

/** Página escolhida no seletor da barra: a Home usa `header.home`; Produto, `header.otherPages`. */
export type PageScope = "home" | "product";

/** Alvos editados no painel flutuante "Cabeçalho" (um painel só, com o acordeão da área clicada). */
export const HEADER_PANEL_TARGETS = [
  "header",
  "header-logo",
  "header-nav",
  "header-subcategories",
  "header-buttons",
] as const satisfies readonly InspectorTargetId[];

export type HeaderPanelTarget = (typeof HEADER_PANEL_TARGETS)[number];

export function isHeaderPanelTarget(id: InspectorTargetId): id is HeaderPanelTarget {
  return (HEADER_PANEL_TARGETS as readonly string[]).includes(id);
}

/** Alvos que abrem um painel flutuante sobre a prévia em vez do inspetor da barra lateral. */
export function isFloatingPanelTarget(id: InspectorTargetId): boolean {
  return id === "announcement" || isHeaderPanelTarget(id);
}
