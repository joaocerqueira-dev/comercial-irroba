# Seção de Conteúdo HTML com animações — design

## Por quê
As propostas usam só seções fixas do LIME. O comercial quer propostas com seções mais
personalizadas e **animadas**, dentro do que a Irroba aceita no módulo
**Configurações > Módulos > Conteúdo HTML**.

Teste feito na loja tessjbaf (03/12/2026): o módulo salva e publica HTML sem filtro —
`<style>`, `<script>` inline e externo, `on*`, `iframe`, `input`, `svg`, `details`. Sem CSP na
vitrine. O conteúdo vai em `#mainContent > #htmlContent-{id} > .container`.

## Estado atual
- Seção custom `kind: "html"` já existe (Studio + `HtmlAiEditor` + exportação como módulo Conteúdo HTML).
- `sanitizeCustomHtmlBlock` (`src/lib/irroba-blocks/sanitize.ts`) remove `script`, `style`,
  `iframe`, `on*` etc. O prompt de `ai-html/route.ts` proíbe tudo isso (só CSS inline).
- `/render` roda em sandbox (origem opaca) com CSP `script-src 'unsafe-inline'`, sem rede,
  sem frames. O Studio recompila o `srcDoc` inteiro, então scripts inline rodam a cada edição.
- `buildStoreBlueprint`/`buildHeuristicBlueprint` (`src/lib/ai/architect.ts`) não geram seções custom.

## Objetivos
1. A seção `kind: "html"` aceita `<style>` e `<script>` inline, para animações (`@keyframes`,
   hover, transições, revelar ao rolar, contadores, faixas em movimento).
2. O que roda na prévia é exatamente o que a exportação manda colar na Irroba.
3. A geração da proposta já inclui seções HTML animadas, com a identidade da loja.
4. O editor por IA do Studio passa a gerar seções animadas.

## Não-objetivos
- Scripts externos (CDN), bibliotecas (GSAP, AOS, Swiper), `iframe`, formulários/`input`.
- Mudar a CSP do `/render` ou o sandbox dos iframes.
- Liberar `<style>`/`<script>` nos outros HTMLs custom (`editorialGalleryCustomHtml`,
  `editorialLookbookCustomHtml`): continuam com o filtro estrito.

## Anti-objetivos (falha mesmo funcionando)
- CSS da seção vazar e mudar o tema (header, botões, fontes) da prévia ou da loja real.
- Script da seção quebrar o runtime da vitrine/inspetor do Studio ou outras seções.
- Animação sem respeito a `prefers-reduced-motion` ou que trave a rolagem no celular.

## Abordagens
- **A (escolhida pelo usuário):** liberar `<style>` e `<script>` inline só na seção HTML; CSS
  escopado no id da seção; JS puro; CSP inalterada. Cobre quase toda animação sem abrir segurança.
- B: A + CDNs/iframes na CSP — mais rico, mas abre a prévia pública e cria dependência de terceiros.
- C: presets de animação por `data-*` sem código livre — mais seguro, porém pouca liberdade.

## Design

### 1. Filtro "rico" — `sanitizeRichHtmlBlock(html, scopeId)` em `sanitize.ts`
Usado só pela seção `kind: "html"` (compilador, exportação, rota `ai-html`, `HtmlAiEditor`).
- Mantém tudo que o filtro estrito já faz (URLs, `srcset`, SMIL, estilo inline).
- **`<style>`**: permitido. CSS processado com `postcss` (já é dependência):
  - todo seletor recebe o prefixo `#<scopeId> `; `:root`, `html`, `body` viram `#<scopeId>`;
  - `@keyframes` ganham sufixo do id (e os `animation`/`animation-name` são renomeados) para não colidir;
  - removidos: `@import`, `@charset`, `@font-face` com URL fora do Google Fonts,
    `expression(`, `javascript:`/`vbscript:`/`data:` em `url()`, `-moz-binding`, `behavior`;
  - `@media`/`@supports` mantidos, com seletores internos também escopados.
- **`<script>`**: só inline (com `src` → removido). Conteúdo mantido e envolvido pelo
  compilador (item 2). Bloqueia `</script` dentro do texto.
- **`on*`**: permitidos (onclick, onmouseenter…). `srcdoc`/`formaction` continuam removidos.
- Continuam proibidos: `iframe`, `object`, `embed`, `applet`, `base`, `meta`, `link`, `form`,
  `input`, `textarea`, `select`, `template`, `noscript`, `math`, `head/html/body`.
- Estilo inline: mesmas regras de hoje (inclusive sem `position:fixed`).
- O CSS do `<style>` passa pelas **mesmas proibições do estilo inline** (`FORBIDDEN_STYLE_PATTERN`,
  inclusive `position:fixed` e `url(data:)`), declaração por declaração.
- `scopeId` é escapado (`CSS.escape`-equivalente) antes de virar seletor; ids antigos podem
  ter qualquer caractere.

### 2. Compilador e exportação
- `renderCustomSectionHtml` (`sections/custom.ts`), ramo `html`: usa o filtro rico com
  `scopeId = sec.id`. Cada script vira
  `(function(root){ try { … } catch(e){ console.warn('[irb-html]', e) } })(document.getElementById('<id>'));`
  — o código recebe `root` (a `<section>`) e um erro não derruba o resto da página.
- **Paridade com a Irroba:** a exportação (`export.ts`) gera um wrapper com o mesmo id:
  `<div id="<id>">…html escopado…</div>` + scripts envolvidos. Assim o mesmo CSS escopado
  funciona dentro de `#htmlContent-{n} .container`. `placementNote` explica: colar em
  "Mostrar códigos" (`</>`) do SunEditor.
- Seções `html` antigas: o Studio salva o HTML cru (o filtro só roda ao compilar/exportar),
  então uma seção antiga pode ter `<style>`/`<script>` que hoje é removido e passará a rodar.
  **Aceito** (decisão minha): quem escreveu foi um usuário autenticado do Studio, a prévia roda
  em sandbox de origem opaca e o CSS sai escopado. Sem migração e sem campo novo no schema.

### 3. Editor por IA (`ai-html/route.ts` + `HtmlAiEditor.tsx`)
- Prompt: permite um `<style>` e um `<script>` inline; seletores relativos à seção; JS usa
  `root` (nunca `document.querySelector` global); animações com `IntersectionObserver`,
  `@keyframes`, `transition`; obrigatório `@media (prefers-reduced-motion: reduce)` desligando
  animação; sem CDN, sem `iframe`, sem `form`. O limite de `currentHtml` em `ai-html/route.ts`
  sobe de 40k para 150k (igual ao schema da seção), para caber CSS/JS embutido.
- "JS usa só `root`" é **orientação ao prompt**, não verificação: o wrapper com try/catch
  isola erros, mas não impede acesso global (aceito, roda em sandbox).
- Sanitização da resposta com o filtro rico.
- Modal de prévia do `HtmlAiEditor` (`sandbox=""`) passa a `sandbox="allow-scripts"` para
  mostrar a animação (continua sem `allow-same-origin`).

### 4. Geração da proposta (`architect.ts`)
- Novo módulo `src/lib/layout-patterns/animated-html-presets.ts` com 2 presets
  determinísticos, preenchidos com cores, fontes, textos e imagens do blueprint:
  1. **Faixa em movimento** (marquee) com benefícios/frases da marca;
  2. **Editorial com revelar ao rolar** (imagem + texto entrando com fade/slide).
  Sem preset de "números da marca": o scraper não traz esses dados e a proposta mostraria
  números inventados (decisão do usuário).
- `buildHeuristicBlueprint` adiciona os 2 presets como `customSections` (kind `html`) e os
  posiciona no `layout` (faixa logo após o hero; editorial antes do rodapé).
  `buildStoreBlueprint` (modo IA) herda do base heurístico — sem chamada extra de IA.
- Saem do mesmo filtro rico; nada novo no schema (usa `CustomHtmlSectionSchema`).

### 5. Testes (Vitest)
- `sanitizeRichHtmlBlock`: mantém `<style>`/script inline/`onclick`; remove `script[src]`,
  `iframe`, `@import`, `url(javascript:)`; escopa seletores, `:root`/`body`, `@media` e renomeia `@keyframes`.
- Compilador: seção html com script sai envolvida em IIFE com `root`; exportação contém o
  mesmo HTML/CSS escopado.
- Heurística: blueprint gerado tem as 2 seções animadas no layout e passa no schema.
- Filtro estrito continua removendo `<style>`/`<script>` nos HTMLs editoriais.

## Decisões minhas (para conferir)
- Presets determinísticos na geração, em vez de IA gerando seção sob medida (sem custo/tempo
  extra; a IA sob medida fica no editor do Studio).
- 2 presets por proposta, posições fixas acima.

## Status
Aprovado pelo usuário em 03/12/2026.
- `position:fixed` continua bloqueado; formulários/inputs fora.

## Deixado para quem implementar
- Visual exato de cada preset (dentro da identidade LIME e da paleta do blueprint).
- Nome final do helper de escopo de CSS e onde ele mora.
