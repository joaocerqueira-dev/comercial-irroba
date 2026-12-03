import { LIME_DESKTOP_MIN_PX } from "./header";

/** Gatilhos do estado de interação do LIME (hover, drawer, dropdown da conta e busca abertos). */
const INTERACTION_TRIGGERS = [
  ".headerContent:hover",
  ".headerContent:has(.drawer[open])",
  ".headerContent:has(.dropdown-active)",
  ".headerContent:has(.search__content.show)",
];
/** Gatilhos que trocam o logo em qualquer largura (sem o hover). */
const OPEN_TRIGGERS = INTERACTION_TRIGGERS.slice(1);

const CAT = ".headerContent_categories #categories-content.drawer";
const LINKS = `${CAT} .categoriesList .categoriesList__item a`;
const LINK_ICONS = `${CAT} .categoriesList .categoriesList__item:not(.categoriesList__item--all) svg`;

function each(triggers: string[], suffix: string): string {
  return triggers.map((t) => `${t}${suffix}`).join(",");
}

/** Regras de cor/logo do estado de interação para um conjunto de gatilhos. */
function interactionRules(triggers: string[]): string {
  const links = triggers.flatMap((t) => [`${t} ${LINKS}`, `${t} ${LINK_ICONS}`]).join(",");
  return `    ${each(triggers, "")}{background-color:var(--headerContent-background-hover,var(--headerContent-background,var(--default-headerContent-background)))}
    ${links}{color:var(--categoryLink-foreground-hover,var(--categoryLink-foreground,currentColor))}
    ${each(triggers, " .btn")}{background-color:var(--headerContent-btn-background-hover,var(--headerContent-btn-background,transparent))!important;color:var(--headerContent-btn-foreground-hover,var(--headerContent-btn-foreground,var(--primary)))!important}
    ${each(triggers, " .headerContent_logo img")}{filter:var(--logo-filter,none)}`;
}

/** Troca `#default_logo` por `#hover_logo` (só quando o logo de interação existe). */
function hoverLogoSwap(triggers: string[]): string {
  return `    ${each(
    triggers.map((t) => `${t}:has(#hover_logo)`),
    " #default_logo"
  )}{display:none}
    ${each(
      triggers.map((t) => `${t}:has(#hover_logo)`),
      " #hover_logo"
    )}{display:block}`;
}

/**
 * Cabeçalho LIME, parte 3: desktop (a partir de 1024px) com grids dos 3 layouts, lista de
 * categorias em linha e dropdown de subcategorias; estado de interação; rolagem (`body.scrolled`,
 * `body.scroll-up` e `--header-hide-on-scroll`). Regras literais do LIME, reformatadas.
 */
export function cssHeaderLime(): string {
  const d = `@media (min-width: ${LIME_DESKTOP_MIN_PX}px)`;
  const SEC = `${CAT} section`;
  return `    /* ===== Cabeçalho LIME: desktop ===== */
    ${d} {
    header.irb-header{align-items:center;display:flex;flex-direction:column;justify-content:center;padding:var(--header-padding-y,var(--spacing-4)) var(--header-padding-x,var(--spacing-4));padding-bottom:0}
    header.irb-header>.container{gap:var(--spacing-4)}
    .headerContent{--headerContent-padding-x:var(--spacing-6);--headerContent-padding-y:var(--spacing-4);grid-template-areas:"logo logo logo categories search account cart";grid-template-columns:repeat(3,40px) 1fr repeat(3,40px)}
    .headerContent_logo{justify-content:flex-start}
    .headerContent_logo img{height:var(--logo-height,auto);width:var(--logo-width,100%)}
    .headerContent_categories{align-items:center;display:flex;height:100%;justify-content:center}
    .headerContent_categories [data-target=categories-content]{display:none!important}
    ${CAT}{display:flex;flex-direction:row;height:auto;opacity:1;padding:0;pointer-events:auto;position:unset;transform:unset;visibility:visible;width:100%}
    ${CAT} .drawer__background{display:none}
    ${SEC}{display:contents}
    ${SEC}>div:not(.drawer__content){display:none}
    ${SEC} .drawer__content{background-color:transparent;height:auto;overflow-y:visible;width:100%}
    ${SEC} .categoriesList{color:var(--categoryLink-foreground,var(--white));display:flex;flex-direction:row;flex-wrap:wrap;gap:var(--category-list-gap);height:40px;justify-content:var(--categoryLink-align,flex-start);margin-bottom:0;overflow:hidden;width:100%}
    ${SEC} .categoriesList--scrollable{overflow:visible}
    /* Muitas categorias: como no LIME, a linha de 1º nível quebra (flex-wrap) dentro de 40px e o ul
       fica com overflow visível, para o dropdown de 360px aparecer inteiro mesmo nas pontas. Os itens
       que caem fora da primeira linha recebem [hidden] no runtime (só a partir de 1024px), então a
       primeira linha sempre começa pelos primeiros itens, com qualquer alinhamento. */
    .headerContent_categories,${CAT},${SEC} .drawer__content{min-width:0}
    ${SEC} .categoriesList.nav{min-width:0;overflow:visible}
    ${SEC} .categoriesList.nav>.categoriesList__item[hidden]{display:none!important}
    ${SEC} .categoriesList .categoriesList__item{flex-shrink:0;position:relative;width:max-content}
    ${SEC} .categoriesList .categoriesList__item .categoriesList__link{gap:var(--spacing-2)}
    ${SEC} .categoriesList .categoriesList__item svg{height:16px;width:16px}

    /* Dropdown de subcategorias: centralizado no item, como no LIME. Perto das bordas da janela o
       runtime grava --sub-shift no li para que ele fique entre 8px e a largura menos 8px. */
    ${SEC} .categoriesList--sub{align-items:flex-start;backdrop-filter:blur(var(--subcategory-background-blur,10px));-webkit-backdrop-filter:blur(var(--subcategory-background-blur,10px));background-color:var(--subcategory-background,var(--body-background));border-radius:var(--dropdown-radius,var(--radius-2xl));color:var(--subcategory-foreground,var(--body-foreground));display:none;flex-direction:column;flex-wrap:nowrap;height:max-content;justify-content:flex-start;left:calc(50% + var(--sub-shift,0px));max-height:400px!important;opacity:0;overflow-y:auto;padding:var(--dropdown-padding,var(--spacing-4));position:absolute;top:100%;transform:translateX(-50%) scale(.9);transition:all .2s ease-in-out;visibility:hidden;width:360px;z-index:5}
    ${SEC} .categoriesList--sub.categoriesList--flex{display:flex}
    ${SEC} .categoriesList--sub a{width:100%;--categoryLink-foreground:var(--subcategory-foreground,currentColor);--categoryLink-foreground-hover:var(--subcategory-foreground,currentColor);--categoryLink-font-size:var(--subcategory-font-size,inherit);--categoryLink-font-weight:var(--subcategory-font-weight,inherit);--categoryLink-font-style:var(--subcategory-font-style,inherit);--categoryLink-text-decoration:var(--subcategory-text-decoration,none);--categoryLink-text-transform:var(--subcategory-text-transform,none);justify-content:var(--subcategory-align,flex-start)}
    ${SEC} .categoriesList--sub .categoriesList__item{height:max-content;padding:0;width:100%}
    ${SEC} .categoriesList__item:hover>.categoriesList,${SEC} .categoriesList__item>[open]+.categoriesList{opacity:1;transform:translateX(-50%) scale(1);visibility:visible}

    /* Layouts */
    .headerContent--layout-2{--headerContent-radius:40px;grid-template-areas:"logo logo logo . search account cart" "categories categories categories categories categories categories categories";grid-template-columns:repeat(3,40px) 1fr repeat(3,40px);grid-template-rows:repeat(2,auto)}
    .headerContent--layout-2 .drawer__content:has(.categoriesList.nav){border-radius:0;border-top:1px solid var(--secondary-light);padding-top:var(--spacing-6)!important}
    .headerContent--layout-2 .categoriesList.nav{justify-content:center}
    .headerContent--layout-3{--headerContent-radius:24px;grid-template-areas:"search . . logo . account cart" "categories categories categories categories categories categories categories";grid-template-columns:repeat(3,40px) 1fr repeat(3,40px);grid-template-rows:repeat(2,auto)}
    .headerContent--layout-3 .drawer__content:has(.categoriesList.nav){border-radius:0;border-top:1px solid var(--secondary-light);padding-top:var(--spacing-4)!important}
    .headerContent--layout-3 .categoriesList.nav{justify-content:center}
    .headerContent--layout-3 .headerContent_logo{justify-content:center}
    .headerContent--layout-3 .headerContent_logo img{max-width:150px}
    header.irb-header.filled .headerContent{--headerContent-radius:0}

    /* Estado de interação (só desktop) */
${interactionRules(INTERACTION_TRIGGERS)}
    .headerContent:hover:has(#hover_logo) #default_logo{display:none}
    .headerContent:hover:has(#hover_logo) #hover_logo{display:block}
    header.irb-header.filled:has(.dropdown-active),header.irb-header.filled:has(.search__content.show){--header-background:var(--headerContent-background-hover,var(--headerContent-background))}

    /* Ocultar ao rolar */
    body.scrolled header.irb-header{transform:translateY(calc(var(--header-hide-on-scroll, 0)*-100%))}
    }

    /* ===== Rolagem (todas as larguras) ===== */
${interactionRules(["body.scrolled .headerContent"])}
    body.scrolled header.irb-header.filled{--header-background:var(--headerContent-background-hover,var(--headerContent-background))}
${hoverLogoSwap(["body.scrolled .headerContent"])}
    /* drawer, dropdown e busca abertos também trocam o logo, em qualquer largura */
${hoverLogoSwap(OPEN_TRIGGERS)}
    body.scrolled.scroll-up header.irb-header{transform:translateY(0)}`;
}
