# Contrato entre os agentes (Fase 1)

Este arquivo é a **fonte da verdade** para os agentes que trabalham em paralelo. Quem precisar mudar algo aqui deve parar e reportar à sessão principal. Não altere por conta própria.

## A. Schema do blueprint (`src/lib/types/blueprint.ts`, entrega A)

### A.1 `visualOverrides.header`
```ts
type Hex = string;                     // "#rrggbb"; validado no compilador com sanitizeCssColor
type Opacity = number;                 // 0..1
type TextTransform = "none" | "uppercase" | "lowercase" | "capitalize";
type Decoration = "none" | "underline";
type Align = "flex-start" | "center" | "flex-end";
type FontSize = 12 | 14 | 16 | 18;

interface HeaderScopeStyle {           // um conjunto para a Home, outro para as demais páginas
  position: "relative" | "sticky" | "fixed";
  hideOnScroll: boolean;
  gradientEnabled: boolean;
  menu:        { background: Hex; backgroundSecondary: Hex | ""; gradientStart: Hex; gradientEnd: Hex; opacity: Opacity; blurPx: number /*0..100*/ };
  menuHover:   { background: Hex; opacity: Opacity };
  buttons:     { background: Hex; opacity: Opacity; foreground: Hex; searchForeground: Hex };
  buttonsHover:{ background: Hex; opacity: Opacity; foreground: Hex; searchForeground: Hex };
  mobileIcons: { background: Hex; opacity: Opacity; foreground: Hex; backgroundHover: Hex; opacityHover: Opacity; foregroundHover: Hex };
  categoryLink:{ foreground: Hex; foregroundHover: Hex; fontSize: FontSize; decoration: Decoration; transform: TextTransform; align: Align };
  subcategory: { background: Hex; opacity: Opacity; blurPx: number; foreground: Hex; fontSize: FontSize; decoration: Decoration; transform: TextTransform; align: Align; bold: boolean; italic: boolean };
  logo:        { url: string | "";       // "" = usa brand.logoUrl
                 hoverUrl: string | "";  // "" = não renderiza #hover_logo
                 hoverFilter: "none" | "grayscale(100%) invert(1)" };
}

interface HeaderOverrides {
  filled: boolean;                                   // "Expandir cabeçalho": compartilhado
  logoSize: { widthPx: number; heightPx: number; mobileWidthPx: number; mobileHeightPx: number }; // compartilhado; 0 = automático
  home: HeaderScopeStyle;
  otherPages: HeaderScopeStyle;
  // Campos legados (position, expanded, gradientTransition, background, foreground, backgroundOpacity,
  // blurPx, highContrastLogoOnHover, categoryCase, logoHeightPx, linkHoverColor, linkHoverStyle,
  // linkHoverBackground): continuam aceitos como OPCIONAIS no parse e só são lidos pela migração.
}
```
Regras:
- O schema faz `z.preprocess(normalizeHeaderOverrides, ...)`: um header antigo, sem `home`, vira o formato novo. `normalizeHeaderOverrides` é exportada de `blueprint.ts`.
- Migração do formato antigo:
  - `position`: `overlay` vira `fixed`, `sticky` fica `sticky`, `default` vira `relative`. Vale para os dois escopos.
  - `expanded` vira `filled`.
  - `gradientTransition` vira `gradientEnabled`.
  - `background` vira `menu.background` e também `menuHover.background`.
  - `backgroundOpacity` vira `menu.opacity`.
  - `blurPx` vira `menu.blurPx`.
  - `foreground` vira `buttons.foreground`, `buttonsHover.foreground`, `categoryLink.foreground`, `searchForeground` e `mobileIcons.foreground`.
  - `linkHoverColor` vira `categoryLink.foregroundHover`.
  - `categoryCase` (`normal` passa a ser `none`) vira `categoryLink.transform`.
  - `highContrastLogoOnHover = true` vira `logo.hoverFilter = "grayscale(100%) invert(1)"`.
  - `logoHeightPx` vira `logoSize.heightPx`.
  - `otherPages` recebe uma cópia de `home`, com `position: "sticky"`.
- Os defaults de tudo que faltar vêm de `LIME_HEADER_DEFAULTS` (A.4).

### A.2 `visualOverrides.announcement` (tarja)
Os campos atuais continuam. Entram estes, opcionais, com default:
```ts
opacity: Opacity (1); radiusPx: number | null (null = segue o tema; com header.filled vira 0);
fontSizePx: 12|14|16|18 (14); transform: TextTransform ("none"); decoration: Decoration ("none");
bold: boolean (false); italic: boolean (false)
```

### A.3 `theme` e `sections.categories`
```ts
theme.colorPalette: "default"|"orange"|"indigo"|"emerald"|"terracotta"|"sand"|"custom"   // default "custom" para blueprints antigos
theme.typographyPreset: "default"|"modern"|"classic"|"clean"|"strong"|"friendly"|"custom"  // default "custom"
theme.typography: {
  title: { sizePx: 14|16|18|20|22|24|32; transform: TextTransform; align: "left"|"center"|"right"; bold: boolean; italic: boolean; underline: boolean };
  text:  { sizePx: 12|14|16|18;          transform: TextTransform; align: "left"|"center"|"right"; bold: boolean; italic: boolean; underline: boolean };
}  // default: title {24,"none","left",true,false,false}; text {14,"none","left",false,false,false}
sections.categories[i].children?: { label: string; href: string; imageUrl?: string }[]   // default []; só 1 nível na Fase 1
```
Os campos atuais `headingFont`, `bodyFont`, `radius`, `headerLayout` e `btn*` continuam e são os que a tela Configurações edita.

### A.4 `src/lib/layout-patterns/lime-presets.ts`
Exporta:
- `LIME_COLOR_PALETTES: Record<PaletteId, {label; colors: {primaryBackground, primaryForeground, secondaryBackground, secondaryForeground, neutralBackground, neutralForeground, bodyBackground, bodyForeground}}>`. Os valores estão em `configuracoes.md`.
- `LIME_TYPOGRAPHY_PRESETS: Record<TypographyPresetId, {label; heading; body}>`.
- `LIME_HEADER_DEFAULTS: { home: HeaderScopeStyle; otherPages: HeaderScopeStyle; filled: false; logoSize }`. Os defaults estão em `campos-cabecalho.md`; `home.position = "fixed"` e `otherPages.position = "sticky"`.
- `LIME_ANNOUNCEMENT_DEFAULTS`.
- `applyColorPalette(theme, id)` e `applyTypographyPreset(theme, id)`: funções puras que devolvem o `theme` novo. As cores dos botões não mudam.

### A.5 Tabela campo LIME → caminho no blueprint
Usada pelo compilador (variáveis CSS), pelo export e pelo painel ("desfazer" e "Como configurar"). `S` = `visualOverrides.header.home` ou `.otherPages`.

| LIME | blueprint |
|---|---|
| header-position | S.position |
| header-hide-on-scroll | S.hideOnScroll |
| config_header_filled | visualOverrides.header.filled |
| config_header_gradient_enabled | S.gradientEnabled |
| headerContent-background / -opacity | S.menu.background / S.menu.opacity |
| headerContent-before-background | S.menu.backgroundSecondary |
| headerContent-gradient-start / -end | S.menu.gradientStart / gradientEnd |
| header-background-blur | S.menu.blurPx |
| headerContent-background-hover / -hover-opacity | S.menuHover.background / opacity |
| headerContent-btn-background / -opacity / -btn-foreground / search-foreground | S.buttons.* |
| headerContent-btn-background-hover / -hover-opacity / -btn-foreground-hover / search-foreground-hover | S.buttonsHover.* |
| mobileHeaderIcon-* | S.mobileIcons.* |
| categoryLink-* | S.categoryLink.* |
| subcategory-* | S.subcategory.* |
| logo-filter | S.logo.hoverFilter |
| config_logo_home / config_logo_other_pages | home.logo.url / otherPages.logo.url |
| config_hover_logo_home / config_hover_logo_other_pages | home.logo.hoverUrl / otherPages.logo.hoverUrl |
| config_image_logo_width/height, mobile_* | visualOverrides.header.logoSize.* |
| overline-* | visualOverrides.announcement.* |
| header-layout | theme.headerLayout |
| border-radius | theme.radius |
| btn-primary-background … btn-secondary-outline | theme.btn* |

## B. DOM do cabeçalho compilado (entrega B), usado pelo inspector (entrega C)
- `<header class="irb-header [filled]" data-irb-header>` contém `.container > .headerContent.headerContent--layout-N[.headerContent--gradient]` e, **depois do `.container`**, `<div id="overlineModule" class="overlineModule" data-irb-overline>`.
- Seletores estáveis que o inspector usa. **Não renomear:**

| Alvo do inspector | Seletor |
|---|---|
| `announcement` | `.overlineModule` |
| `header-logo` | `.headerContent_logo` |
| `header-nav` | `.headerContent_categories` (ao clicar num link de 1º nível) |
| `header-subcategories` (**novo**) | `.categoriesList--sub` |
| `header-buttons` (**novo**) | `.headerContent_search, .headerContent_account, .headerContent_cart` |
| `header` | `header.irb-header` |

- Na resolução do clique, a ordem de `closest()` precisa ser: overline → subcategorias → logo → botões → categorias → header. A tarja está dentro do header e por isso vem antes.
- Os IDs que o runtime atual usa **continuam existindo**:
  - `irb-open-mobile-menu`: botão de menu, também `data-drawer-open data-target="categories-content"`.
  - `irb-go-home-logo`: o `<a>` do logo.
  - `irb-toggle-search`: botão da busca.
  - `irb-open-account`, `irb-account-wrap`, `irb-account-dropdown`: conta.
  - `irb-open-cart`, `irb-cart-count`: sacola.
  - O modal de busca `#irb-search-modal` continua fora do header. Ao abrir, o runtime adiciona `.search__content.show` num marcador dentro de `.headerContent_search`, para ativar o estado de interação.
- Classes de estado que o runtime aplica:
  - `body.scrolled` quando `scrollY > 0`; `body.scroll-up` ao rolar para cima.
  - `#categories-content[open]` com o drawer aberto.
  - `.dropdown-active` na `.dropdown` da conta aberta.
  - `header.is-hidden` não é usado: o LIME faz isso via `body.scrolled` e `--header-hide-on-scroll`.
- Classes do body: `page-common-home common-home` na Home. As views de produto e de categoria **trocam** essas classes pelas próprias (`page-product`, `page-product-category`), para que valham as variáveis do escopo `otherPages`.

## C. Mensagens Studio ↔ preview
Continuam as do `runtime/inspector.ts`. Duas novas:
- Studio → preview: `{ type: "irb-studio:set-page", page: "home" | "product" }` troca a view para Home ou para o primeiro produto.
- Preview → Studio: o `irb-studio:state` já existente passa a incluir `page`.

## D. Decisões da Entrega A (commit 043a4bb), em vigor
- **Migração da posição** (revisada após o code-review): `overlay` vira Home `fixed` e demais `sticky`. `sticky` e `default`/`relative` antigos valem para os dois escopos. Sem `position`, Home `fixed` e demais `sticky`. Mesma regra do gerador (`buildLimeHeaderOverrides`).
- **Migração de cores de header antigo:** `buttons`, `buttonsHover` e `mobileIcons` (fundo e fundo ao tocar) recebem o `background` antigo e a opacidade antiga. `categoryLink.foregroundHover` recebe `linkHoverColor` ou, na falta dele, o `foreground` antigo. Header transparente (opacidade 0) tem `menu.blurPx = 0`.
- **"Cor de fundo secundária"** (`menu.backgroundSecondary`): não sabemos que efeito ela tem no LIME. Fica **oculta no painel** e não é emitida no CSS até ser confirmada.
- **Defaults sem equivalente no LIME:**
  - gradiente: #E7D158 → #171716 (paleta Padrão);
  - `mobileIcons.foregroundHover`: #000000;
  - `menu.blurPx`: 20;
  - `categoryLink.foregroundHover`: #000000 (antes era a cor primária);
  - tarja: fundo #111827 e texto #FFFFFF.
- **`colorPalette`/`typographyPreset` = "custom":** `apply*` só marca o id e não troca cores nem fontes. O modal "Personalizar Cores" grava as 8 cores e marca `custom`.
- **Campos legados do header:** continuam opcionais no schema. Compilador, export e Studio **devem parar de lê-los e de escrevê-los**; passam a usar `home`, `otherPages`, `filled` e `logoSize`.
- **Fontes dos presets:**
  - Incluir as fontes dos presets que ainda não estão em `ALLOWED_FONTS` (`src/lib/layout-patterns/typography.ts`) — no mínimo Quicksand e Fira Sans — é tarefa do **lime-compilador**.
  - Incluí-las em `src/components/studio/fontOptions.ts` é tarefa do **lime-studio-ui**.
- **Typecheck:** não existe script `typecheck`. Use `npx tsc --noEmit -p .`.
