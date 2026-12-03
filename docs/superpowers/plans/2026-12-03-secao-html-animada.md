# Seção de Conteúdo HTML animada — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A seção custom `kind: "html"` aceita `<style>` e `<script>` inline (CSS escopado no id da seção), o editor por IA gera seções animadas e a geração da proposta já inclui 2 seções HTML animadas.

**Architecture:** Um filtro "rico" novo (`rich-html.ts`) sanitiza sem remover `<style>`/script inline/`on*`; uma função de compilação escopa o CSS com `postcss` e envolve cada script num IIFE que recebe `root`. Compilador e exportação usam a mesma função (paridade prévia × Irroba). Presets determinísticos entram em `buildHeuristicBlueprint`.

**Tech Stack:** TypeScript, cheerio, postcss (já dependências), Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-secao-html-animada-design.md`

## Global Constraints
- Sem dependência nova. Sem mudança na CSP do `/render` nem em `PREVIEW_SANDBOX_FLAGS`.
- Sem campo novo no schema; usa `CustomHtmlSectionSchema` (`html` até 150000).
- Filtro estrito `sanitizeCustomHtmlBlock` continua igual e continua sendo usado em `html-blocks.ts` (HTMLs editoriais).
- Proibidos no filtro rico: `script[src]`, `iframe`, `object`, `embed`, `applet`, `base`, `meta`, `link`, `form`, `input`, `textarea`, `select`, `template`, `noscript`, `math`, `head`, `html`, `body`, atributos `srcdoc`/`formaction`.
- CSS do `<style>` passa por `FORBIDDEN_STYLE_PATTERN` (inclusive `position:fixed`, `@import`, `url(data:)`), declaração por declaração.
- Textos de UI e de prompt em pt-BR. Commits `tipo(escopo): mensagem` em pt-BR. Sem push.
- Validar com `npx tsc --noEmit`, `npm run lint`, `npx vitest run`.

## Review Focus
- Id da seção com caracteres especiais (`custom-html-a.b`, aspas, espaço) → seletor escapado e válido; teste no Task 1.
- `</script>` ou `</style>` dentro do texto do script/CSS → não fecha a tag antes; teste no Task 1.
- `@keyframes` com mesmo nome em duas seções → não colidem (renomeados com sufixo do id); teste no Task 1.
- Script com erro de sintaxe/execução → demais seções e runtime continuam (IIFE + try/catch); teste no Task 2 (string contém wrapper com `try`).
- Seção antiga sem `<style>`/`<script>` → saída igual à de hoje, exceto wrapper; teste no Task 2.

---

### Task 1: Filtro rico e compilação de HTML animado

**Files:**
- Create: `src/lib/irroba-blocks/rich-html.ts`
- Modify: `src/lib/irroba-blocks/sanitize.ts` (exportar `FORBIDDEN_STYLE_PATTERN`, `sanitizeInlineStyle` e o laço de atributos, reutilizados — sem mudar comportamento do filtro estrito)
- Test: `src/lib/__tests__/rich-html.test.ts`

**Interfaces:**
- Produces:
  - `sanitizeRichHtmlBlock(raw: string | null | undefined): string` — sanitiza, preserva `<style>` e `<script>` inline como texto cru (idempotente; não escopa nem envolve). Usado em rota `ai-html` e no `HtmlAiEditor`.
  - `compileRichHtmlBlock(raw: string | null | undefined, scopeId: string): string` — `sanitizeRichHtmlBlock` + escopo do CSS em `#<scopeId>` + scripts envolvidos. Retorna só o conteúdo interno (sem wrapper).
  - `scopeCss(css: string, scopeId: string): string` (exportada para teste).

- [ ] **Step 1: Escrever testes que falham** em `rich-html.test.ts`:
  - `sanitizeRichHtmlBlock` mantém `<style>`, `<script>console.log(1)</script>` e `onclick`; remove `<script src="https://x/y.js">`, `<iframe>`, `<form>`, `<input>`, `srcdoc`; `href="javascript:..."` vira `#`.
  - `scopeCss(".a{color:red} :root{--x:1} body{margin:0} @media (max-width:768px){.b{display:none}}", "s1")` contém `#s1 .a`, `#s1{--x:1}` (ou `#s1 {`), `#s1{margin:0}`, `@media (max-width:768px)` com `#s1 .b`.
  - `scopeCss("@keyframes fade{from{opacity:0}} .a{animation:fade 1s}", "s1")` renomeia para `fade-s1` nos dois lugares; também `animation-name`.
  - `scopeCss("@import url(x.css); .a{position:fixed;color:red;background:url(data:x)}", "s1")` sem `@import`, sem `position`, sem `url(data:`, mantém `color:red`.
  - `scopeCss(".a{}", 'a"b c.d')` gera seletor escapado (`#a\"b\ c\.d .a`).
  - `compileRichHtmlBlock('<div>x</div><script>root.dataset.ok="1"</script>', "s1")` contém `(function(root){try{` e `document.getElementById("s1")`; o texto `</script` dentro do script vira `<\/script`.
  - `compileRichHtmlBlock` com `<style>.a{}</style>` produz `#s1 .a`.

- [ ] **Step 2: Rodar** `npx vitest run src/lib/__tests__/rich-html.test.ts` — Expected: FAIL (módulo inexistente).

- [ ] **Step 3: Implementar `rich-html.ts`**. cheerio igual ao filtro estrito, com lista de proibidos própria (Global Constraints). `scopeCss` com `postcss.parse`: `walkRules` prefixa cada seletor (ignorando regras dentro de `@keyframes`; `:root|html|body` → `#id`); `walkAtRules('import'|'charset')` remove; `@font-face` só mantém se `src` aponta para `fonts.gstatic.com`; `walkDecls` remove declarações que casam `FORBIDDEN_STYLE_PATTERN`; `@keyframes nome` → `nome-<idSlug>` e substitui o nome em `animation`/`animation-name`. Escape do id: implementar `cssEscapeIdent` (equivalente a `CSS.escape`, sem depender do DOM). Script envolvido:
```js
(function(root){try{ /*código*/ }catch(e){console.warn("[irb-html]",e)}})(document.getElementById(<JSON do id>));
```
  usando `safeJsonForScript` (de `sanitize.ts`) para o id e trocando `</script` por `<\/script` no código.

- [ ] **Step 4: Rodar o teste** — Expected: PASS. Rodar também `npx vitest run src/lib/__tests__/compiler.test.ts` — Expected: PASS (filtro estrito intocado).

- [ ] **Step 5: Commit** — `feat(html): filtro rico com style e script inline escopados`

### Task 2: Compilador e exportação usam o HTML rico

**Files:**
- Modify: `src/lib/irroba-blocks/compiler/sections/custom.ts` (ramo `kind === "html"`)
- Modify: `src/lib/irroba-blocks/compiler/export.ts:407-416` (bloco `sec.kind === "html"`)
- Test: `src/lib/__tests__/rich-html-compiler.test.ts`

**Interfaces:**
- Consumes: `compileRichHtmlBlock(raw, scopeId)` do Task 1.

- [ ] **Step 1: Testes que falham** (blueprint de `buildHeuristicBlueprint` de fixture existente em `compiler.test.ts`, com `customSections` = uma seção html `id: "custom-html-t1"` contendo `<style>.a{color:red}</style><div class="a">x</div><script>root.dataset.ok="1"</script>` e entrada no `layout`):
  - `compileStorefrontDocument(bp)` contém `<section class="htmlContent" id="custom-html-t1"`, `#custom-html-t1 .a` e `(function(root){try{`.
  - O bloco exportado (`compileIrrobaExport(bp).htmlBlocks`, item `id === "custom-html-t1"`) tem `html` começando com `<div id="custom-html-t1">` e contendo o mesmo `#custom-html-t1 .a` e o mesmo wrapper de script.
  - Seção html antiga sem style/script (`<p>oi</p>`) → saída compilada contém `<p>oi</p>` sem `<script`.

- [ ] **Step 2: Rodar** `npx vitest run src/lib/__tests__/rich-html-compiler.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implementar**: em `custom.ts` trocar `sanitizeCustomHtmlBlock(sec.html)` por `compileRichHtmlBlock(sec.html, sec.id)`. Em `export.ts`, `html: \`<div id="${escapeAttr(sec.id)}">${compileRichHtmlBlock(sec.html, sec.id)}</div>\``; `placementNote`: "Seção HTML com CSS e animações. Cole em Mostrar códigos (</>) do SunEditor no módulo Conteúdo HTML."

- [ ] **Step 4: Rodar** o teste novo + `npx vitest run src/lib/__tests__/compiler.test.ts` (atualizar snapshot só se a diferença for o wrapper esperado: `npx vitest run -u <arquivo>`) — Expected: PASS.

- [ ] **Step 5: Commit** — `feat(html): seção HTML compila e exporta com CSS escopado e scripts`

### Task 3: Editor por IA gera seções animadas

**Files:**
- Modify: `src/app/api/previews/[id]/ai-html/route.ts` (limite `currentHtml`, regras do prompt ~linhas 119-125, sanitização ~163)
- Modify: `src/components/studio/HtmlAiEditor.tsx` (`buildSafeIframeSrcDoc` ~82, texto ~489, `sandbox` ~542)
- Test: `src/lib/__tests__/ai-html-route.test.ts` (criar se não houver teste da rota; seguir o mock de IA usado em `backend-robustness-routes.test.ts`)

**Interfaces:**
- Consumes: `sanitizeRichHtmlBlock`, `compileRichHtmlBlock` do Task 1.

- [ ] **Step 1: Teste que falha**: com a IA mockada devolvendo `{"html":"<style>.a{animation:f 1s}</style><div class=\"a\">x</div><script>root.x=1</script><iframe src=\"https://e\"></iframe>"}`, a resposta da rota mantém `<style>` e `<script>` e não tem `<iframe`. Body com `currentHtml` de 100000 caracteres não retorna 400.

- [ ] **Step 2: Rodar** — Expected: FAIL.

- [ ] **Step 3: Implementar**:
  - `currentHtml: z.string().max(150000).optional()`.
  - Substituir as regras 1 e 2 do prompt por (texto exato):
    - `1. Use HTML semântico com estilos inline e, se precisar de animação, UM bloco <style> e UM bloco <script> inline. Os seletores do <style> são relativos à seção (serão escopados automaticamente).`
    - `2. No <script>, use apenas a variável root (o elemento da seção) — nunca document.querySelector global. Prefira IntersectionObserver, @keyframes e transition.`
    - `3. Obrigatório incluir @media (prefers-reduced-motion: reduce) desligando animações.`
    - `4. PROIBIDO: <script src>, bibliotecas externas/CDN, <iframe>, <form>, <input>, position:fixed e @import.`
    (renumerar as regras seguintes.)
  - Linha ~163: `sanitizeRichHtmlBlock(parsed.html)`.
  - `HtmlAiEditor`: `buildSafeIframeSrcDoc` usa `<div id="irb-preview">${compileRichHtmlBlock(rawHtml, "irb-preview")}</div>`; `sandbox="allow-scripts"`; texto "Preview isolado em sandbox seguro (SunEditor · CSS e animações)."

- [ ] **Step 4: Rodar** o teste + `npx tsc --noEmit` — Expected: PASS, sem erros.

- [ ] **Step 5: Commit** — `feat(ia): editor HTML gera seções com CSS e animações`

### Task 4: Presets animados na geração da proposta

**Files:**
- Create: `src/lib/layout-patterns/animated-html-presets.ts`
- Modify: `src/lib/ai/architect.ts` (`buildHeuristicBlueprint`, ~linha 404; conferir que `buildStoreBlueprint` mantém `customSections` e `layout` do base)
- Test: `src/lib/__tests__/animated-html-presets.test.ts`

**Interfaces:**
- Consumes: `CustomSection`, `DEFAULT_SECTION_LAYOUT`, `CUSTOM_SECTION_MODULE_LABELS` de `src/lib/types/blueprint.ts`; `compileRichHtmlBlock` (só no teste).
- Produces: `buildAnimatedHtmlPresets(bp: StoreBlueprint): CustomSection[]` — retorna `[marquee, editorialReveal]`, ids fixos `custom-html-marquee` e `custom-html-reveal`, `kind: "html"`, `width: "full"`, títulos "Faixa em Movimento" e "Editorial Animado".

- [ ] **Step 1: Testes que falham**:
  - `buildAnimatedHtmlPresets(bp)` tem 2 itens, ids acima, e cada `html` contém `<style>`, `prefers-reduced-motion`, e nenhum `<script src`/`<iframe`/`position:fixed`.
  - Marquee usa textos de `bp.sections.benefits` (título de pelo menos um aparece) e cor `bp.theme.primaryBackground`.
  - Editorial usa `bp.sections.lookbook?.mainImageUrl` ou imagem de produto, e `bp.brand.name`; tem `<script>` com `IntersectionObserver`.
  - Todo texto da loja sai escapado: benefit com `<b>` aparece como `&lt;b&gt;`.
  - `buildHeuristicBlueprint(fixture)`: `sections.customSections` contém os 2; `sections.layout` tem `custom-html-marquee` logo após `hero` e `custom-html-reveal` imediatamente antes de `newsletter`; `StoreBlueprintSchema.parse(bp)` passa.
  - `compileStorefrontDocument` do blueprint heurístico contém `#custom-html-marquee` e `#custom-html-reveal`.

- [ ] **Step 2: Rodar** `npx vitest run src/lib/__tests__/animated-html-presets.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implementar** os presets (visual a critério do implementador, LIME: paleta e fontes do blueprint via `sanitizeCssColor`/`sanitizeFontName`, textos via `escapeHtml`; marquee com `@keyframes` em CSS puro; editorial com classe `is-in` adicionada por `IntersectionObserver` sobre `root`). Em `buildHeuristicBlueprint`: `customSections: buildAnimatedHtmlPresets(base)` e `layout` = `DEFAULT_SECTION_LAYOUT` com as duas entradas `{ id, label: title, irrobaModule: CUSTOM_SECTION_MODULE_LABELS.html, enabled: true, isCustom: true, customKind: "html" }` inseridas nas posições do teste.

- [ ] **Step 4: Rodar** o teste + `npx vitest run` (suíte inteira; atualizar snapshots golden só quando a única diferença forem as 2 seções novas) — Expected: PASS.

- [ ] **Step 5: Commit** — `feat(gerador): propostas incluem seções HTML animadas`

### Task 5: Verificação final

- [ ] **Step 1:** `npx tsc --noEmit` — Expected: sem erros.
- [ ] **Step 2:** `npm run lint` — Expected: sem erros.
- [ ] **Step 3:** `npx vitest run` — Expected: todos passam.
- [ ] **Step 4:** `npm run dev`, gerar uma prévia nova pelo Studio e conferir no navegador: faixa em movimento após o hero, editorial animando ao rolar, nada vazando no header; exportação mostra o bloco com `<div id="custom-html-...">`.
- [ ] **Step 5:** Commit do spec e do plano (`docs(html): spec e plano da seção HTML animada`). Sem push.
