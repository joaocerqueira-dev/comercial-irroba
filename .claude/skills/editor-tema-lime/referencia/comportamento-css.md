# Cabeçalho LIME: DOM, CSS e comportamento

Fontes: `cdn.irroba.com.br/catalog/view/theme/_lime/stylesheet/stylesheet.min.css` e a loja pública `tessjbaf.irroba.com.br` (body `page-common-home common-home ... radius-none buttons-solid theme-_lime`). As regras abaixo são **literais do LIME**, reformatadas. Regras genéricas de `.drawer`, `.btn` e `.dropdown` vêm do `core.min.css`; delas há só as medidas observadas.

## 1. DOM real (loja pública, layout-1, `filled`)
```html
<header data-component="header" class="filled">
  <div class="container">
    <div class="headerContent headerContent--layout-1">        <!-- + headerContent--gradient quando o gradiente está ligado -->
      <div class="headerContent_categories">
        <button class="btn btn-icon btn-secondary" type="button" data-drawer-open data-target="categories-content" aria-label="Abrir menu">[svg menu]</button>
        <div id="categories-content" class="drawer drawer--left">   <!-- recebe [open] quando aberto (mobile) -->
          <div class="drawer__background" data-drawer-close data-target="categories-content" aria-label="Fechar menu"></div>
          <section>
            <div class="drawer__top filled"><h3>Menu</h3>
              <button class="btn btn-icon btn-sm" data-drawer-close data-target="categories-content" aria-label="close">[svg x]</button></div>
            <div class="filled"><div class="js-login_account"><div class="grid-cols-2 grid">
              <a class="register btn btn-neutral btn-full">Entrar</a> <a class="login btn btn-neutral btn-full">Criar conta</a></div></div></div>
            <div class="drawer__content">
              <ul class="categoriesList nav categoriesList--scrollable">
                <!-- item sem filhos -->
                <li class="categoriesList__item nav-item">
                  <div class="categoriesList__link"><a href="#" title="Teste">Teste</a></div></li>
                <!-- item com subcategorias -->
                <li class="categoriesList__item nav-item">
                  <details><summary><div class="categoriesList__link"><a href="#" title="Kimonos">Kimonos</a>[svg chevron]</div></summary><section></section></details>
                  <ul class="categoriesList categoriesList--sub categoriesList--flex">
                    <li class="categoriesList__item"><div class="categoriesList__link"><a href="#">Essenciais</a></div></li> …
                  </ul></li>
              </ul></div>
          </section>
        </div>
      </div>
      <div class="headerContent_account"><div class="dropdown">   <!-- .dropdown-active quando aberto -->
        <button id="account-toogle" class="btn btn-icon btn-secondary dropdown-toggle" aria-expanded="false" aria-label="Minha conta">[svg]</button></div></div>
      <div class="headerContent_logo"><div id="header-desktop-logo"><a href="#" aria-label="Home Page">
        <img id="hover_logo" src="…" alt="Loja" width="23" height="40">   <!-- só existe se houver logo de interação -->
        <img id="default_logo" src="…" alt="Loja" width="23" height="40"></a></div></div>
      <div class="headerContent_search"><div id="search-v2">
        <button class="btn btn-secondary btn-icon" data-target=".search__content" aria-expanded="false" aria-label="Abrir busca">[svg]</button>
        <!-- .search__content (painel de busca) recebe .show quando aberto --></div></div>
      <div class="headerContent_cart">
        <a class="btn btn-icon btn-secondary cart-toggle" role="button" data-drawer-open data-target="cart-content" aria-label="Abrir sacola">[svg]
          <span id="cart-quantity" class="count-products d-none"><strong>0</strong></span></a></div>
    </div>
  </div>
  <div id="overlineModule" class="overlineModule"><div class="container">
    <div class="overlineModule__list swiper"><div class="swiper-wrapper">
      <div class="overlineModule__item swiper-slide"><div class="overlineModule__text">10x sem juros</div></div> …
    </div></div></div></div>
</header>
```
Atenção:
- A **ordem no DOM** é categories, account, logo, search, cart. A ordem visual vem do `grid-template-areas`.
- A **tarja fica dentro do `<header>`, depois do `.container`**.
- O LIME também tem um item "Mais categorias" (`categoriesList__item--all`) quando as categorias não cabem; não é obrigatório na Fase 1.

## 2. Medidas observadas (desktop 1919px, layout-1, filled, radius-none)
- `header`: 112px de altura (72 do menu mais 40 da tarja), sticky, z-index 1000.
- `.headerContent`: 1280px de largura, 72px de altura, padding 16px 24px, gap 8px.
- `.headerContent .btn-icon`: 40×40, ícone de 16px, raio conforme o tema (0 com `radius-none`; o padrão de `--btn-radius` é 80px).
- Lista de categorias: altura 40px, gap 8px (`--category-list-gap: .5rem`), link de 14px.
- Dropdown de subcategoria: largura 360px (324 visíveis), padding 16px, `position:absolute; top:100%`.
- Tarja: altura mínima de 40px, fonte de 14px.
- Tokens: `--spacing-2: .5rem`, `--spacing-4: 1rem`, `--spacing-6: 1.5rem`, `--radius-2xl: 1rem`, `--font-size-sm: .875rem`.

## 3. Variáveis de cor
O editor grava cada cor como hex mais opacidade, e o tema emite:
```css
--headerContent-background-hex: #ffffff;
--headerContent-background-opacity: 1;
--headerContent-background: color-mix(in srgb, #ffffff 100%, transparent);  /* 100% = opacidade*100 */
```
Os nomes vêm de `campos-cabecalho.md`, com o mesmo padrão para `-hover`, `btn`, `mobileHeaderIcon`, `categoryLink`, `subcategory` e `overline`. Outras variáveis emitidas:
- `--header-position`
- `--header-background-blur: Npx`
- `--categoryLink-text-transform`, `--categoryLink-align`
- `--logo-width`, `--logo-height`, `--logo-mobile-width`, `--logo-mobile-height`
- `--logo-filter`

## 4. Regras base (todas as larguras = mobile first)
```css
header{backdrop-filter:blur(var(--header-background-blur,20px));background-color:var(--header-background,transparent);background-image:var(--header-linear-gradient,none);border-radius:var(--header-radius,0);box-shadow:var(--header-shadow,none);display:flex;flex-direction:column;gap:var(--spacing-4);padding:var(--header-padding-y,var(--spacing-2)) var(--header-padding-x,var(--spacing-2));padding-bottom:0;width:100%;z-index:var(--z-index-header,1050)}
header .container{--container-max-width:var(--header-container-size,1280px)}
header>.container{display:flex;flex-direction:column;gap:var(--spacing-2)}
header.is-hidden{opacity:1;transform:translateY(calc(var(--header-hide-on-scroll, 0)*-100%));visibility:visible}
header:has(.headerContent--gradient){--headerContent-linear-gradient:linear-gradient(90deg,var(--headerContent-gradient-start,var(--neutral)) 0%,var(--headerContent-gradient-end,var(--primary)) 100%)}

.headerContent{align-items:center;display:grid;grid-template-areas:"categories account logo search cart";grid-template-columns:repeat(2,40px) 1fr repeat(2,40px);height:max-content;position:relative;transition:all .6s ease-in-out;width:100%;--headerContent-radius:var(--btn-radius,80px);backdrop-filter:blur(var(--headerContent-background-blur,blur(10.4px)));background-color:var(--headerContent-background,var(--default-headerContent-background));background-image:var(--headerContent-linear-gradient,none);border-radius:var(--headerContent-radius,80px);box-shadow:var(--headerContent-shadow,none);color:var(--headerContent-color,var(--white));font-family:var(--headerContent-font-family,var(--text-font-family));font-size:var(--headerContent-font-size,var(--text-sm));font-weight:var(--headerContent-font-weight,400);gap:var(--headerContent-gap,var(--spacing-2));padding:var(--headerContent-padding-y,var(--spacing-2)) var(--headerContent-padding-x,var(--spacing-2));z-index:var(--headerContent-z-index)}
.headerContent a{color:var(--headerContent-link-color,var(--link-color));text-decoration:none}
.headerContent .btn{background-color:var(--headerContent-btn-background,color-mix(in srgb,var(--background,var(--white)) 10%,transparent))!important;border:1px solid var(--headerContent-btn-border,var(--headerContent-btn-background,…));color:var(--headerContent-btn-foreground,var(--primary))!important}
.headerContent_logo{align-items:center;color:var(--primary);display:flex;grid-area:logo;justify-content:center}
.headerContent_logo img{display:none;height:var(--logo-mobile-height,var(--logo-height,auto));max-width:100%;max-height:100px;object-fit:contain;width:var(--logo-mobile-width,var(--logo-width,100%))}
.headerContent #default_logo{display:block}
.headerContent #hover_logo{display:none}
.headerContent_categories{color:currentColor;grid-area:categories;width:100%}
.headerContent_account{grid-area:account}
.headerContent_account,.headerContent_search{align-items:center;display:flex;justify-content:center}
.headerContent_search{grid-area:search}
.headerContent_cart{align-items:center;display:flex;grid-area:cart;justify-content:center}
.radius-large .headerContent{--headerContent-radius:80px}

/* "Expandir cabeçalho" */
header.filled{--header-padding-y:0;--header-padding-x:0;--overline-radius:0;--headerContent-radius:0;--header-background:var(--headerContent-background);--header-linear-gradient:var(--headerContent-linear-gradient);gap:0}
header.filled:hover{--header-background:var(--headerContent-background-hover,var(--default-headerContent-background))}
header.filled .headerContent{--headerContent-background:transparent;--headerContent-background-hover:transparent;--headerContent-linear-gradient:none}
header.filled .overlineModule>.container{--header-container-size:100%}

/* posição */
.common-home header{position:var(--header-position,fixed);top:var(--header-top,0)}
body:not(.common-home) header{position:sticky;top:var(--header-top,0)}
body.page-product-category header{position:var(--header-position,sticky)}

/* tarja */
.overlineModule{width:100%}
.overlineModule__list{background-color:var(--overline-background,var(--primary));border-radius:var(--overline-radius,var(--default-radius,80px));color:var(--overline-foreground,var(--foreground-default));min-height:40px;width:var(--overline-width,100%)}
.overlineModule__item{align-items:center;display:flex;font-size:var(--overline-font-size,var(--font-size-sm));font-style:var(--overline-font-style,normal);font-weight:var(--overline-font-weight,400);justify-content:center;min-height:40px;text-decoration:var(--overline-text-decoration,none);text-transform:var(--overline-text-transform,none)}
.overlineModule__item .overlineModule__text{padding:0 var(--spacing-4)}
```

## 5. Drawer de categorias (mobile, abaixo de 1024px)
```css
.headerContent_categories>.categoriesList{display:none}
.headerContent_categories #categories-content.drawer{height:100dvh;padding:0}
.headerContent_categories #categories-content.drawer[open]{backdrop-filter:blur(1px);background-color:var(--background-utilities-blanket,rgba(28,27,24,.4));max-height:100dvh;padding:var(--spacing-2)}
.headerContent_categories #categories-content.drawer [data-drawer-close]{--headerContent-btn-background:transparent;--headerContent-btn-foreground:var(--foreground-default)}
#categories-content.drawer .categoriesList{color:var(--foreground-default);list-style:none;padding-left:0}
#categories-content.drawer .categoriesList .categoriesList__link{align-items:center;display:flex;justify-content:space-between;width:100%}
#categories-content.drawer .categoriesList .categoriesList__item{align-items:center;display:flex;flex-wrap:wrap;height:max-content;padding:0 var(--spacing-4)}
#categories-content.drawer .categoriesList .categoriesList__item a{align-items:center;display:flex;height:40px;line-height:2;
  color:var(--categoryLink-foreground,currentColor);font-size:var(--categoryLink-font-size,var(--font-size-sm));font-style:var(--categoryLink-font-style,inherit);font-weight:var(--categoryLink-font-weight,inherit);text-decoration:var(--categoryLink-text-decoration,none);text-transform:var(--categoryLink-text-transform,none)}
/* subcategoria no mobile = acordeão aberto pelo <details open> */
#categories-content.drawer .categoriesList__item .categoriesList{max-height:0;opacity:0;transition:all .2s ease-in-out;visibility:hidden}
#categories-content.drawer .categoriesList__item [open]+.categoriesList{max-height:max-content;opacity:1;visibility:visible}
```
Comportamento genérico do drawer (core): painel à esquerda (`drawer--left`), com `section` branca à esquerda e fundo escurecido (`drawer__background`). Abre com `[data-drawer-open][data-target=id]` e fecha com `[data-drawer-close]`, clicando no fundo ou com Esc. O topo mostra "Menu" e o X; depois vêm Entrar e Criar conta, depois a lista.

## 6. Desktop (a partir de 1024px)
```css
header{align-items:center;display:flex;flex-direction:column;justify-content:center;padding:var(--header-padding-y,var(--spacing-4)) var(--header-padding-x,var(--spacing-4));padding-bottom:0}
header>.container{gap:var(--spacing-4)}
.headerContent{--headerContent-padding-x:var(--spacing-6);--headerContent-padding-y:var(--spacing-4);grid-template-areas:"logo logo logo categories search account cart";grid-template-columns:repeat(3,40px) 1fr repeat(3,40px)}
.headerContent_logo{justify-content:flex-start}
.headerContent_logo img{height:var(--logo-height,auto);width:var(--logo-width,100%)}
.headerContent_categories{align-items:center;display:flex;height:100%;justify-content:center}
.headerContent_categories [data-target=categories-content]{display:none!important}
.headerContent_categories #categories-content.drawer{display:flex;flex-direction:row;height:auto;opacity:1;padding:0;position:unset;transform:unset;visibility:visible;width:100%}
.headerContent_categories #categories-content.drawer .drawer__background{display:none}
.headerContent_categories #categories-content.drawer section{display:contents}
.headerContent_categories #categories-content.drawer section>div:not(.drawer__content){display:none}
.headerContent_categories #categories-content.drawer section .drawer__content{background-color:transparent;height:auto;overflow-y:visible;width:100%}
.headerContent_categories #categories-content.drawer section .categoriesList{color:var(--categoryLink-foreground,var(--white));display:flex;flex-direction:row;flex-wrap:wrap;gap:var(--category-list-gap);height:40px;justify-content:var(--categoryLink-align,flex-start);margin-bottom:0;overflow:hidden;width:100%}
.headerContent_categories #categories-content.drawer section .categoriesList--scrollable{overflow:visible}
… .categoriesList .categoriesList__item{position:relative;width:max-content}
… .categoriesList .categoriesList__item .categoriesList__link{gap:var(--spacing-2)}

/* dropdown de subcategorias */
… section .categoriesList--sub{align-items:flex-start;backdrop-filter:blur(var(--subcategory-background-blur,10px));background-color:var(--subcategory-background,var(--body-background));border-radius:var(--dropdown-radius,var(--radius-2xl));color:var(--subcategory-foreground,var(--body-foreground));display:none;flex-direction:column;flex-wrap:nowrap;height:max-content;justify-content:flex-start;left:50%;max-height:400px!important;opacity:0;overflow-y:auto;padding:var(--dropdown-padding,var(--spacing-4));position:absolute;top:100%;transform:translateX(-50%) scale(.9);transition:all .2s ease-in-out;visibility:hidden;width:360px}
… section .categoriesList--sub.categoriesList--flex{display:flex}
… section .categoriesList--sub a{width:100%;--categoryLink-foreground:var(--subcategory-foreground,currentColor);--categoryLink-font-size:var(--subcategory-font-size,inherit);--categoryLink-font-weight:var(--subcategory-font-weight,inherit);--categoryLink-font-style:var(--subcategory-font-style,inherit);--categoryLink-text-decoration:var(--subcategory-text-decoration,none);--categoryLink-text-transform:var(--subcategory-text-transform,none);justify-content:var(--subcategory-align,flex-start)}
… section .categoriesList--sub .categoriesList__item{height:max-content;padding:0}
… section .categoriesList__item:hover>.categoriesList, … section .categoriesList__item>[open]+.categoriesList{opacity:1;transform:translateX(-50%) scale(1);visibility:visible}
/* mega-menu com imagem (opcional na Fase 1) */
… section .categoriesList--sub:has(.categoriesList__image){display:flex;height:421px;width:727px}
… .categoriesList--sub:has(.categoriesList__image) .categoriesList__item{margin-right:auto;max-width:50%}
… .categoriesList--sub:has(.categoriesList__image) .categoriesList__image{position:absolute;right:0;top:0;width:50%}

/* layouts */
.headerContent--layout-2{--headerContent-radius:40px;grid-template-areas:"logo logo logo . search account cart" "categories categories categories categories categories categories categories";grid-template-columns:repeat(3,40px) 1fr repeat(3,40px);grid-template-rows:repeat(2,auto)}
.headerContent--layout-2 .drawer__content:has(.categoriesList.nav){border-radius:0;border-top:1px solid var(--secondary-light);padding-top:var(--spacing-6)!important}
.headerContent--layout-2 .categoriesList.nav{justify-content:center}
.headerContent--layout-3{--headerContent-radius:24px;grid-template-areas:"search . . logo . account cart" "categories categories categories categories categories categories categories";grid-template-columns:repeat(3,40px) 1fr repeat(3,40px);grid-template-rows:repeat(2,auto)}
.headerContent--layout-3 .drawer__content:has(.categoriesList.nav){border-radius:0;border-top:1px solid var(--secondary-light);padding-top:var(--spacing-4)!important}
.headerContent--layout-3 .categoriesList.nav{justify-content:center}
.headerContent--layout-3 .headerContent_logo{justify-content:center}
.headerContent--layout-3 .headerContent_logo img{max-width:150px}
```
No mobile, o layout-2 usa `grid-template-areas:"categories logo logo logo . search account cart"` com `repeat(4,40px) 1fr repeat(3,40px)` e `--headerContent-radius:40px`. Layout-1 e layout-3 usam a grid base.

## 7. Estado de interação (só a partir de 1024px)
Gatilhos: `.headerContent:hover`, `.headerContent:has(.drawer[open])`, `:has(.dropdown-active)` e `:has(.search__content.show)`.
```css
X{background-color:var(--headerContent-background-hover,var(--headerContent-background,…))}
X .headerContent_categories #categories-content.drawer .categoriesList .categoriesList__item a,
X … .categoriesList__item:not(.categoriesList__item--all) svg{color:var(--categoryLink-foreground-hover,var(--categoryLink-foreground,currentColor))}
X .btn{background-color:var(--headerContent-btn-background-hover,var(--headerContent-btn-background,…))!important;color:var(--headerContent-btn-foreground-hover,var(--headerContent-btn-foreground,var(--primary)))!important}
X .headerContent_logo img{filter:var(--logo-filter,none)}
.headerContent:hover:has(#hover_logo) #default_logo{display:none}
.headerContent:hover:has(#hover_logo) #hover_logo{display:block}
```

## 8. Rolagem (todas as larguras)
O runtime do LIME coloca `body.scrolled` quando `scrollY > 0` e `body.scroll-up` quando a rolagem é para cima.
```css
body.scrolled .headerContent, body.scrolled .headerContent:has(.drawer[open]) …{background-color:var(--headerContent-background-hover,…)}
body.scrolled .headerContent … .categoriesList__item a{color:var(--categoryLink-foreground-hover,…)}
body.scrolled .headerContent .btn{…mesmas cores -hover dos botões…}
body.scrolled .headerContent .headerContent_logo img{filter:var(--logo-filter,none)}
body.scrolled .headerContent:has(#hover_logo) #default_logo{display:none}
body.scrolled .headerContent:has(#hover_logo) #hover_logo{display:block}
/* drawer/dropdown/busca abertos também trocam o logo, em qualquer largura */
.headerContent:has(.drawer[open]):has(#hover_logo) #default_logo{display:none} (idem dropdown-active, search__content.show)
/* ocultar ao rolar: --header-hide-on-scroll = 1 quando o campo está ligado, senão 0 */
@media (min-width:1024px){ body.scrolled header{transform:translateY(calc(var(--header-hide-on-scroll, 0)*-100%))} }
body.scrolled.scroll-up header{transform:translateY(0)}
```

## 9. Ícones no mobile (abaixo de 1024px)
Os campos `mobileHeaderIcon-*` controlam o fundo e a cor dos botões `.btn-icon` do cabeçalho no mobile, e as versões `-hover` controlam o estado ao tocar ou rolar. Implementação no Studio: dentro de `@media (max-width:1023px)`, `.headerContent .btn{--headerContent-btn-background:var(--mobileHeaderIcon-background);--headerContent-btn-foreground:var(--mobileHeaderIcon-foreground);--headerContent-btn-background-hover:var(--mobileHeaderIcon-background-hover);--headerContent-btn-foreground-hover:var(--mobileHeaderIcon-foreground-hover)}`.

## 10. Escopo Home e demais páginas
O LIME emite as variáveis da Home para `.common-home` e as das outras páginas para `body:not(.common-home)`. O selo do editor indica qual conjunto está sendo editado.
