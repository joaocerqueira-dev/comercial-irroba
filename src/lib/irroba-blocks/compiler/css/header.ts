import type { StorefrontContext } from "../context";

/** Breakpoint do LIME entre o cabeçalho mobile (drawer) e o desktop. */
export const LIME_DESKTOP_MIN_PX = 1024;

function block(selector: string, decls: string[]): string {
  return `    ${selector} {\n${decls.map((d) => `      ${d}`).join("\n")}\n    }`;
}

/**
 * Cabeçalho LIME, parte 1: tokens próprios do preview (sem depender do core.min.css da Irroba),
 * variáveis por escopo (Home = `.common-home`, demais = `body:not(.common-home)`), regras base
 * mobile first e a tarja (`.overlineModule`) dentro do header. Regras literais do LIME, reformatadas.
 */
export function cssHeader(ctx: StorefrontContext): string {
  const { radiusTokens, homeVars, otherPagesVars, logoSizeVars, overlineVars } = ctx.header;
  return `    /* ===== Cabeçalho Tema LIME: tokens e variáveis ===== */
${block("header.irb-header", [
  "--header-background: initial;",
  "--spacing-2: .5rem;",
  "--spacing-4: 1rem;",
  "--spacing-6: 1.5rem;",
  "--font-size-sm: .875rem;",
  "--text-sm: .875rem;",
  `--radius-2xl: ${radiusTokens.card};`,
  `--btn-radius: ${radiusTokens.btn};`,
  `--default-radius: ${radiusTokens.btn};`,
  "--category-list-gap: .5rem;",
  "--primary: var(--primary-background);",
  "--neutral: var(--neutral-background);",
  "--white: #ffffff;",
  "--foreground-default: var(--body-foreground);",
  "--link-color: currentColor;",
  "--secondary-light: rgba(0, 0, 0, 0.08);",
  "--background-utilities-blanket: rgba(28, 27, 24, .4);",
  "--z-index-header: 100;",
])}
${block("body", [...logoSizeVars, ...overlineVars])}
${block(".common-home", homeVars)}
${block("body:not(.common-home)", otherPagesVars)}

    /* Regras base (todas as larguras, mobile first) */
    header.irb-header{backdrop-filter:blur(var(--header-background-blur,20px));-webkit-backdrop-filter:blur(var(--header-background-blur,20px));background-color:var(--header-background,transparent);background-image:var(--header-linear-gradient,none);border-radius:var(--header-radius,0);box-shadow:var(--header-shadow,none);display:flex;flex-direction:column;gap:var(--spacing-4);padding:var(--header-padding-y,var(--spacing-2)) var(--header-padding-x,var(--spacing-2));padding-bottom:0;width:100%;z-index:var(--z-index-header,1050);transition:transform .3s ease-in-out}
    header.irb-header .container{--container-max-width:var(--header-container-size,1280px);max-width:var(--container-max-width);width:100%;margin:0 auto;padding:0}
    header.irb-header>.container{display:flex;flex-direction:column;gap:var(--spacing-2)}
    header.irb-header:has(.headerContent--gradient){--headerContent-linear-gradient:linear-gradient(90deg,var(--headerContent-gradient-start,var(--neutral)) 0%,var(--headerContent-gradient-end,var(--primary)) 100%)}

    .headerContent{align-items:center;display:grid;grid-template-areas:"categories account logo search cart";grid-template-columns:repeat(2,40px) 1fr repeat(2,40px);height:max-content;position:relative;transition:all .6s ease-in-out;width:100%;--headerContent-radius:var(--btn-radius,80px);backdrop-filter:blur(var(--headerContent-background-blur,blur(10.4px)));background-color:var(--headerContent-background,var(--default-headerContent-background));background-image:var(--headerContent-linear-gradient,none);border-radius:var(--headerContent-radius,80px);box-shadow:var(--headerContent-shadow,none);color:var(--headerContent-color,var(--white));font-family:var(--headerContent-font-family,var(--text-font-family));font-size:var(--headerContent-font-size,var(--text-sm));font-weight:var(--headerContent-font-weight,400);gap:var(--headerContent-gap,var(--spacing-2));padding:var(--headerContent-padding-y,var(--spacing-2)) var(--headerContent-padding-x,var(--spacing-2));z-index:var(--headerContent-z-index)}
    .headerContent a{color:var(--headerContent-link-color,var(--link-color));text-decoration:none}
    .headerContent_search .btn{--headerContent-btn-foreground:var(--search-foreground);--headerContent-btn-foreground-hover:var(--search-foreground-hover)}
    .headerContent .btn{background-color:var(--headerContent-btn-background,color-mix(in srgb,var(--background,var(--white)) 10%,transparent))!important;border:1px solid var(--headerContent-btn-border,var(--headerContent-btn-background,transparent));color:var(--headerContent-btn-foreground,var(--primary))!important}
    .headerContent_logo{align-items:center;color:var(--primary);display:flex;grid-area:logo;justify-content:center;min-width:0}
    .headerContent_logo img{display:none;height:var(--logo-mobile-height,var(--logo-height,auto));max-width:100%;max-height:100px;object-fit:contain;width:var(--logo-mobile-width,var(--logo-width,100%))}
    .headerContent #default_logo{display:block}
    .headerContent #hover_logo{display:none}
    .headerContent_logo img[hidden]{display:none!important}
    .headerContent_logo a{display:flex;align-items:center;min-width:0}
    .headerContent_logo_text{color:var(--headerContent-btn-foreground,currentColor);font-family:var(--title-font-family);font-size:1.25rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .headerContent_logo_text[hidden]{display:none}
    .headerContent_categories{color:currentColor;grid-area:categories;width:100%}
    .headerContent_account{grid-area:account}
    .headerContent_account,.headerContent_search{align-items:center;display:flex;justify-content:center}
    .headerContent_search{grid-area:search}
    .headerContent_cart{align-items:center;display:flex;grid-area:cart;justify-content:center}
    .radius-large .headerContent{--headerContent-radius:80px}
    .headerContent--layout-2{--headerContent-radius:40px;grid-template-areas:"categories logo logo logo . search account cart";grid-template-columns:repeat(4,40px) 1fr repeat(3,40px)}

    /* "Expandir cabeçalho" */
    header.irb-header.filled{--header-padding-y:0;--header-padding-x:0;--overline-radius:0;--headerContent-radius:0;--header-background:var(--headerContent-background);--header-linear-gradient:var(--headerContent-linear-gradient);gap:0}
    header.irb-header.filled:hover{--header-background:var(--headerContent-background-hover,var(--default-headerContent-background))}
    header.irb-header.filled .headerContent{--headerContent-background:transparent;--headerContent-background-hover:transparent;--headerContent-linear-gradient:none;--headerContent-radius:0}
    header.irb-header.filled .overlineModule>.container{--header-container-size:100%}

    /* Posição por escopo */
    .common-home header.irb-header{position:var(--header-position,fixed);top:var(--header-top,0)}
    body:not(.common-home) header.irb-header{position:var(--header-position,sticky);top:var(--header-top,0)}
    body.page-product-category header.irb-header{position:var(--header-position,sticky)}

    /* Tarja (overline) dentro do header */
    .overlineModule{width:100%}
    .overlineModule__list{background-color:var(--overline-background,var(--primary));border-radius:var(--overline-radius,var(--default-radius,80px));color:var(--overline-foreground,var(--foreground-default));min-height:40px;overflow:hidden;width:var(--overline-width,100%)}
    .overlineModule__item{align-items:center;display:flex;font-size:var(--overline-font-size,var(--font-size-sm));font-style:var(--overline-font-style,normal);font-weight:var(--overline-font-weight,400);justify-content:center;min-height:40px;text-align:center;text-decoration:var(--overline-text-decoration,none);text-transform:var(--overline-text-transform,none)}
    .overlineModule__item .overlineModule__text{padding:0 var(--spacing-4)}

    /* Tarja rolante (ticker): uma mensagem por vez */
    .overlineModule--ticker{position:relative}
    .overlineModule--ticker .swiper-wrapper{position:relative;height:40px;overflow:hidden}
    .overlineModule__slide {
      position: absolute;
      inset: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      opacity: 0;
      transform: translate3d(0, 100%, 0);
      transition: transform 0.48s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.38s ease;
      pointer-events: none;
      will-change: transform, opacity;
    }
    .overlineModule--ticker[data-transition="slide-horizontal"] .overlineModule__slide {
      transform: translate3d(100%, 0, 0);
    }
    .overlineModule--ticker[data-transition="fade"] .overlineModule__slide {
      transform: translate3d(0, 0, 0);
    }
    .overlineModule--ticker .overlineModule__slide.is-resetting {
      transition: none !important;
      opacity: 0;
    }
    .overlineModule--ticker .overlineModule__slide.is-active,
    .overlineModule--ticker[data-transition="slide-horizontal"] .overlineModule__slide.is-active,
    .overlineModule--ticker[data-transition="fade"] .overlineModule__slide.is-active {
      opacity: 1;
      transform: translate3d(0, 0, 0);
      pointer-events: auto;
    }
    .overlineModule--ticker .overlineModule__slide.is-leaving {
      opacity: 0;
      transform: translate3d(0, -100%, 0);
    }
    .overlineModule--ticker[data-transition="slide-horizontal"] .overlineModule__slide.is-leaving {
      opacity: 0;
      transform: translate3d(-100%, 0, 0);
    }
    .overlineModule--ticker[data-transition="fade"] .overlineModule__slide.is-leaving {
      opacity: 0;
      transform: translate3d(0, 0, 0);
    }`;
}
