import { IRROBA_ICONS } from "../../icons";
import { escapeAttr, escapeHtml } from "../../sanitize";
import { STOREFRONT_GRAYS as G } from "@/lib/layout-patterns";
import type { StoreBlueprint } from "@/lib/types/blueprint";
import type { StorefrontContext } from "../context";
import { renderAnnouncementBar } from "./announcement";

/** Limite de categorias de 1º nível no menu (o LIME esconde o excedente com overflow). */
const MAX_HEADER_CATEGORIES = 20;
/** Limite de subcategorias por item (só 1 nível na Fase 1). */
const MAX_SUBCATEGORIES = 30;

/** Chips de categoria usados no modal de pesquisa e na página de categoria. */
export function renderCategoryPillsHtml(bp: StoreBlueprint): string {
  return bp.sections.categories
    .slice(0, 8)
    .map(
      (c) =>
        `<button type="button" class="catFilterChip" data-filter-cat="${escapeAttr(c.label)}">${escapeHtml(c.label)}</button>`
    )
    .join("");
}

/** `filterLabel`: categoria aberta no clique (a subcategoria abre a página da categoria pai). */
function categoryAnchor(label: string, filterLabel: string = label): string {
  const safe = escapeAttr(label);
  return `<a href="#categoria" class="categoryLink" title="${safe}" data-filter-cat="${escapeAttr(filterLabel)}">${escapeHtml(label)}</a>`;
}

/** `ul.categoriesList` do LIME: item simples ou item com `<details>` + `categoriesList--sub`. */
function renderCategoriesList(bp: StoreBlueprint): string {
  const items = bp.sections.categories.slice(0, MAX_HEADER_CATEGORIES).map((c) => {
    const children = (c.children ?? []).filter((ch) => ch.label.trim()).slice(0, MAX_SUBCATEGORIES);
    if (children.length === 0) {
      return `<li class="categoriesList__item nav-item"><div class="categoriesList__link">${categoryAnchor(c.label)}</div></li>`;
    }
    const subItems = children
      .map(
        (ch) =>
          `<li class="categoriesList__item"><div class="categoriesList__link">${categoryAnchor(ch.label, c.label)}</div></li>`
      )
      .join("");
    return `<li class="categoriesList__item nav-item">
                  <details><summary><div class="categoriesList__link">${categoryAnchor(c.label)}${IRROBA_ICONS.chevronDown}</div></summary><section></section></details>
                  <ul class="categoriesList categoriesList--sub categoriesList--flex">${subItems}</ul></li>`;
  });
  return `<ul class="categoriesList nav categoriesList--scrollable">
                ${items.join("\n                ")}
              </ul>`;
}

/** Logo LIME: `#hover_logo` (só com logo de interação) e `#default_logo`, com dados dos 2 escopos. */
function renderLogo(bp: StoreBlueprint, ctx: StorefrontContext): string {
  const { logo, logoAttrSize } = ctx.header;
  const alt = escapeAttr(bp.brand.name);
  const sizeAttrs = `${logoAttrSize.width > 0 ? ` width="${logoAttrSize.width}"` : ""}${
    logoAttrSize.height > 0 ? ` height="${logoAttrSize.height}"` : ""
  }`;
  // A página inicial é a view do primeiro render; o runtime troca as imagens ao mudar de view.
  const home = logo.home;
  const hoverImg = home.hoverUrl
    ? `<img id="hover_logo" src="${escapeAttr(home.hoverUrl)}" alt="${alt}"${sizeAttrs} />`
    : `<img data-irb-hover-logo alt="${alt}"${sizeAttrs} hidden />`;
  const defaultImg = home.url
    ? `<img id="default_logo" src="${escapeAttr(home.url)}" alt="${alt}"${sizeAttrs} />`
    : `<img id="default_logo" alt="${alt}"${sizeAttrs} hidden />`;
  const textLogo = `<span class="headerContent_logo_text"${home.url ? " hidden" : ""}>${escapeHtml(bp.brand.name)}</span>`;
  const data = [
    `data-logo-home="${escapeAttr(logo.home.url)}"`,
    `data-logo-other="${escapeAttr(logo.otherPages.url)}"`,
    `data-hover-logo-home="${escapeAttr(logo.home.hoverUrl)}"`,
    `data-hover-logo-other="${escapeAttr(logo.otherPages.hoverUrl)}"`,
  ].join(" ");
  return `<div class="headerContent_logo"><div id="header-desktop-logo" ${data}><a href="#home" id="irb-go-home-logo" aria-label="Home Page">
          ${hoverImg}
          ${defaultImg}
          ${textLogo}</a></div></div>`;
}

/** Cabeçalho no DOM do Tema LIME (categorias, conta, logo, busca, sacola + tarja) e o modal de pesquisa. */
export function renderHeader(bp: StoreBlueprint, ctx: StorefrontContext): string {
  const { layout, filled, gradient } = ctx.header;
  const categoryPillsHtml = renderCategoryPillsHtml(bp);
  const headerClass = `irb-header${filled ? " filled" : ""}`;
  const contentClass = `headerContent headerContent--${layout}${gradient.home ? " headerContent--gradient" : ""}`;

  return `  <div class="irb-account-backdrop" id="irb-account-backdrop" aria-hidden="true"></div>

  <header data-component="header" class="${headerClass}" data-irb-header>
    <div class="container">
      <div class="${contentClass}" data-gradient-home="${gradient.home ? 1 : 0}" data-gradient-other="${gradient.otherPages ? 1 : 0}">
        <div class="headerContent_categories">
          <button class="btn btn-icon btn-secondary" type="button" id="irb-open-mobile-menu" data-drawer-open data-target="categories-content" aria-label="Abrir menu" aria-expanded="false" aria-controls="categories-content">${IRROBA_ICONS.menu}</button>
          <div id="categories-content" class="drawer drawer--left">
            <div class="drawer__background" data-drawer-close data-target="categories-content" aria-label="Fechar menu"></div>
            <section>
              <div class="drawer__top filled"><h3>Menu</h3>
                <button class="btn btn-icon btn-sm" type="button" data-drawer-close data-target="categories-content" aria-label="Fechar menu">${IRROBA_ICONS.close}</button></div>
              <div class="filled"><div class="js-login_account"><div class="grid-cols-2 grid">
                <a href="#" class="register btn btn-neutral btn-full" data-account-action="login">Entrar</a> <a href="#" class="login btn btn-neutral btn-full" data-account-action="register">Criar conta</a></div></div></div>
              <div class="drawer__content">
              ${renderCategoriesList(bp)}
              </div>
            </section>
          </div>
        </div>
        <div class="headerContent_account"><div class="dropdown" id="irb-account-wrap">
          <button type="button" id="irb-open-account" class="btn btn-icon btn-secondary dropdown-toggle" aria-label="Minha conta" aria-expanded="false" aria-haspopup="menu">${IRROBA_ICONS.person}</button>
          <div class="irb-account-dropdown" id="irb-account-dropdown" role="menu" aria-label="Opções da conta">
            <button type="button" class="irb-account-dropdown__item irb-account-dropdown__item--primary" data-account-action="login" role="menuitem">
              ${IRROBA_ICONS.person}
              <span>Entrar</span>
            </button>
            <button type="button" class="irb-account-dropdown__item irb-account-dropdown__item--secondary" data-account-action="register" role="menuitem">
              <span class="irb-account-dropdown__plus">+</span>
              <span>Criar conta</span>
            </button>
          </div>
        </div></div>
        ${renderLogo(bp, ctx)}
        <div class="headerContent_search"><div id="search-v2">
          <button type="button" id="irb-toggle-search" class="btn btn-secondary btn-icon" data-target=".search__content" aria-expanded="false" aria-controls="irb-search-modal" aria-label="Abrir busca">${IRROBA_ICONS.search}</button>
          <div class="search__content" aria-hidden="true"></div></div></div>
        <div class="headerContent_cart">
          <a href="#" id="irb-open-cart" class="btn btn-icon btn-secondary cart-toggle" role="button" data-drawer-open data-target="cart-content" aria-label="Abrir sacola">${IRROBA_ICONS.shoppingBag}
            <span id="irb-cart-count" class="count-products d-none">0</span></a></div>
      </div>
    </div>
${renderAnnouncementBar(bp, ctx)}
  </header>

  <!-- Pop-up Modal de Pesquisa (Padrão Tema LIME) -->
  <div class="irb-search-modal-backdrop" id="irb-search-modal" aria-hidden="true" role="dialog" aria-modal="true" aria-label="Pesquisar na loja">
    <div class="irb-search-modal-card" id="irb-search-modal-card">
      <div class="irb-search-modal-top">
        <form class="irb-search-form" id="irb-search-form">
          <input type="search" id="irb-search-input" placeholder="O que você está procurando?" aria-label="Buscar produtos" autocomplete="off" />
          <button type="submit" class="headerSearchSubmit" aria-label="Pesquisar">
            ${IRROBA_ICONS.search}
          </button>
        </form>
        <button type="button" class="headerSearchClose" id="irb-close-search" aria-label="Fechar busca">&times;</button>
      </div>
      <div class="irb-search-modal-body">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${G.gray500};margin-bottom:8px;">Categorias populares</div>
        <div class="catFilterChips" style="margin-bottom:14px;">${categoryPillsHtml}</div>
        <div id="irb-search-live-title" style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${G.gray500};">Sugestões em destaque</div>
        <div class="irb-search-results" id="irb-search-live-results"></div>
      </div>
    </div>
  </div>`;
}
