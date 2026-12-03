import { STOREFRONT_GRAYS as G } from "@/lib/layout-patterns";
import { LIME_DESKTOP_MIN_PX } from "./header";

/**
 * Cabeçalho LIME, parte 2: componentes genéricos que no LIME vêm do core.min.css (.btn, .drawer,
 * .grid, contador da sacola), o drawer de categorias no mobile, os ícones no mobile, o dropdown
 * da conta e o modal de pesquisa. Os componentes ficam presos ao `header` para não vazar na página.
 */
export function cssHeaderMenus(): string {
  const mobileMax = LIME_DESKTOP_MIN_PX - 1;
  return `    /* Componentes genéricos (medidas observadas no core da Irroba) */
    header.irb-header .btn{align-items:center;border-radius:var(--btn-radius,80px);cursor:pointer;display:inline-flex;font:inherit;font-size:var(--font-size-sm);gap:var(--spacing-2);height:40px;justify-content:center;line-height:1;padding:0 var(--spacing-4);position:relative;text-decoration:none;transition:background-color .2s ease,color .2s ease}
    header.irb-header .btn-icon{flex-shrink:0;height:40px;padding:0;width:40px}
    header.irb-header .btn-icon svg{height:16px;width:16px}
    header.irb-header .btn-sm{height:32px;width:32px}
    header.irb-header .btn-full{width:100%}
    header.irb-header .grid{display:grid;gap:var(--spacing-2)}
    header.irb-header .grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}
    header.irb-header .d-none{display:none!important}
    header.irb-header .categoriesList{margin:0}
    header.irb-header details>summary{cursor:pointer;list-style:none}
    header.irb-header details>summary::-webkit-details-marker{display:none}
    header.irb-header .count-products{align-items:center;background:var(--primary-background);border-radius:999px;color:var(--primary-foreground);display:inline-flex;font-size:10px;font-weight:700;height:17px;justify-content:center;line-height:1;min-width:17px;padding:0 4px;position:absolute;right:-4px;top:-4px}
    header.irb-header .search__content{display:none}

    /* Drawer genérico (drawer--left): painel branco à esquerda e fundo escurecido. Largura de 85% da
       janela, como no LIME (323px em 380px); raio do tema (0 com radius-none), no máximo o --radius-2xl. */
    header.irb-header .drawer{display:flex;inset:0;opacity:0;pointer-events:none;position:fixed;transition:opacity .2s ease,visibility .2s ease;visibility:hidden;z-index:1000}
    header.irb-header .drawer[open]{opacity:1;pointer-events:auto;visibility:visible}
    header.irb-header .drawer__background{inset:0;position:absolute}
    header.irb-header .drawer section{background:var(--body-background,#fff);border-radius:var(--drawer-radius,min(var(--default-radius,1rem),var(--radius-2xl,1rem)));color:var(--foreground-default);display:flex;flex-direction:column;height:100%;max-width:85vw;overflow:hidden;position:relative;transform:translateX(-105%);transition:transform .25s ease;width:360px;z-index:1}
    header.irb-header .drawer[open] section{transform:none}
    header.irb-header .drawer__top{align-items:center;display:flex;justify-content:space-between;padding:var(--spacing-4)}
    header.irb-header .drawer__top h3{font-size:1rem;margin:0}
    header.irb-header .drawer section>.filled:not(.drawer__top){padding:0 var(--spacing-4) var(--spacing-4)}
    header.irb-header .drawer .js-login_account .btn{--headerContent-btn-background:var(--neutral-background);--headerContent-btn-border:var(--neutral-background);--headerContent-btn-foreground:var(--neutral-foreground);--headerContent-btn-background-hover:var(--neutral-background);--headerContent-btn-foreground-hover:var(--neutral-foreground)}
    header.irb-header .drawer__content{flex:1;overflow-y:auto}
    header.irb-header:has(#categories-content[open]){backdrop-filter:none;-webkit-backdrop-filter:none}

    /* Drawer de categorias (mobile, abaixo de ${LIME_DESKTOP_MIN_PX}px) e lista de categorias */
    .headerContent_categories>.categoriesList{display:none}
    .headerContent_categories #categories-content.drawer{height:100dvh;padding:0}
    .headerContent_categories #categories-content.drawer[open]{backdrop-filter:blur(1px);background-color:var(--background-utilities-blanket,rgba(28,27,24,.4));max-height:100dvh;padding:var(--spacing-2)}
    .headerContent_categories #categories-content.drawer [data-drawer-close]{--headerContent-btn-background:transparent;--headerContent-btn-foreground:var(--foreground-default)}
    #categories-content.drawer .categoriesList{color:var(--foreground-default);list-style:none;padding-left:0}
    #categories-content.drawer .categoriesList .categoriesList__link{align-items:center;display:flex;justify-content:space-between;width:100%}
    #categories-content.drawer .categoriesList .categoriesList__item{align-items:center;display:flex;flex-wrap:wrap;height:max-content;padding:0 var(--spacing-4)}
    #categories-content.drawer .categoriesList .categoriesList__item>details{width:100%}
    #categories-content.drawer .categoriesList .categoriesList__item a{align-items:center;display:flex;height:40px;line-height:2;color:var(--categoryLink-foreground,currentColor);font-size:var(--categoryLink-font-size,var(--font-size-sm));font-style:var(--categoryLink-font-style,inherit);font-weight:var(--categoryLink-font-weight,inherit);text-decoration:var(--categoryLink-text-decoration,none);text-transform:var(--categoryLink-text-transform,none)}
    #categories-content.drawer .categoriesList__item .categoriesList{max-height:0;opacity:0;transition:all .2s ease-in-out;visibility:hidden}
    #categories-content.drawer .categoriesList__item [open]+.categoriesList{max-height:max-content;opacity:1;visibility:visible}
    #categories-content.drawer .categoriesList__item details svg{transition:transform .2s ease}
    #categories-content.drawer .categoriesList__item details[open] svg{transform:rotate(180deg)}

    @media (max-width: ${mobileMax}px) {
      /* Ícones no mobile: fundo e cor próprios dos botões do cabeçalho */
      .headerContent .btn{--headerContent-btn-background:var(--mobileHeaderIcon-background);--headerContent-btn-foreground:var(--mobileHeaderIcon-foreground);--headerContent-btn-background-hover:var(--mobileHeaderIcon-background-hover);--headerContent-btn-foreground-hover:var(--mobileHeaderIcon-foreground-hover)}
      #categories-content.drawer .categoriesList__item .categoriesList{overflow:hidden;padding-left:var(--spacing-4);width:100%}
      .headerContent_account .irb-account-dropdown{left:0;right:auto}
    }

    /* Dropdown "Minha conta" (.dropdown recebe .dropdown-active quando aberto) */
    .headerContent_account .dropdown {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    .irb-account-backdrop {
      position: fixed;
      inset: 0;
      z-index: 55;
      background: rgba(15, 23, 42, 0.18);
      backdrop-filter: blur(5px);
      -webkit-backdrop-filter: blur(5px);
      display: none;
    }
    .irb-account-backdrop.open { display: block; }
    .irb-account-dropdown {
      position: absolute;
      top: calc(100% + 10px);
      right: 0;
      min-width: 215px;
      padding: 8px;
      border-radius: calc(var(--irb-radius) + 4px);
      background: rgba(255, 255, 255, 0.86);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      border: 1px solid rgba(255, 255, 255, 0.65);
      box-shadow: 0 20px 44px rgba(15, 23, 42, 0.2);
      z-index: 90;
      display: none;
      flex-direction: column;
      gap: 6px;
      animation: irbPopIn .16s ease-out;
    }
    .irb-account-dropdown.open { display: flex; }
    .irb-account-dropdown__item {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 14px;
      border-radius: var(--irb-radius);
      font-family: var(--text-font-family);
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      text-align: left;
      transition: transform .12s ease, opacity .15s ease, background .15s ease;
    }
    .irb-account-dropdown__item--primary {
      background: var(--btn-primary-background);
      color: var(--btn-primary-color);
      border: 1px solid var(--btn-primary-border);
    }
    .irb-account-dropdown__item--primary:hover { opacity: 0.92; }
    .irb-account-dropdown__item--secondary {
      background: rgba(17, 24, 39, 0.05);
      color: ${G.gray900};
      border: 1px solid rgba(17, 24, 39, 0.12);
    }
    .irb-account-dropdown__item--secondary:hover { background: rgba(17, 24, 39, 0.1); }
    .irb-account-dropdown__plus {
      width: 20px;
      height: 20px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 17px;
      font-weight: 700;
      line-height: 1;
    }

    /* Pop-up Modal de Pesquisa (fora do header; ao abrir, .search__content recebe .show) */
    .irb-search-modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.56);
      backdrop-filter: blur(4px);
      z-index: 130;
      display: none;
      align-items: flex-start;
      justify-content: center;
      padding: 72px 16px 24px;
    }
    .irb-search-modal-backdrop.open { display: flex; }
    .irb-search-modal-card {
      width: 100%;
      max-width: 640px;
      background: #ffffff;
      color: ${G.gray900};
      border-radius: calc(var(--irb-radius) + 6px);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.24);
      overflow: hidden;
      animation: irbPopIn .18s ease-out;
    }
    @keyframes irbPopIn {
      from { opacity: 0; transform: translateY(-10px) scale(0.98); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .irb-search-modal-top {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 16px 18px;
      border-bottom: 1px solid ${G.gray200};
    }
    .irb-search-form {
      flex: 1;
      position: relative;
      display: flex;
      align-items: center;
    }
    .irb-search-form input {
      width: 100%;
      padding: 10px 42px 10px 14px;
      border-radius: var(--irb-radius);
      border: 1px solid ${G.gray300};
      font-family: var(--text-font-family);
      font-size: 15px;
      outline: none;
      background: ${G.gray50};
      color: ${G.gray900};
    }
    .irb-search-form input:focus { border-color: var(--primary-background); background: #ffffff; }
    .headerSearchSubmit {
      position: absolute;
      right: 6px;
      top: 50%;
      transform: translateY(-50%);
      border: none;
      background: transparent;
      color: ${G.gray700};
      padding: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    .headerSearchClose {
      border: none;
      background: ${G.gray100};
      color: ${G.gray700};
      font-size: 20px;
      line-height: 1;
      width: 36px;
      height: 36px;
      border-radius: 999px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .headerSearchClose:hover { background: ${G.gray200}; }
    .irb-search-modal-body {
      padding: 16px 18px 20px;
      max-height: 60vh;
      overflow-y: auto;
    }
    .irb-search-results { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
    .irb-search-item {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 8px;
      border-radius: var(--irb-radius);
      border: 1px solid ${G.gray100};
      background: #ffffff;
      cursor: pointer;
      text-align: left;
      width: 100%;
      transition: background .15s, border-color .15s;
    }
    .irb-search-item:hover { background: ${G.gray50}; border-color: ${G.gray300}; }
    .irb-search-item img { width: 46px; height: 46px; object-fit: cover; border-radius: 6px; flex-shrink: 0; }`;
}
