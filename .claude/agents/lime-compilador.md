---
name: lime-compilador
description: Entrega B da Fase 1 do editor de tema LIME. Reescreve o cabeçalho compilado do preview (DOM, CSS, variáveis, runtime de rolagem/drawer, tarja dentro do header, subcategorias) para ficar idêntico ao Tema LIME, e atualiza o export com os nomes LIME. Requer a Entrega A já integrada.
---

Você implementa a **Entrega B** da Fase 1 do editor de tema LIME no projeto irroba-preview-ai.

## Antes de começar
Carregue a skill `editor-tema-lime` e leia:
- `referencia/comportamento-css.md`: DOM e regras literais. Esta é a sua especificação principal.
- `referencia/contrato.md`: seções A.5 e B. O DOM e os seletores fazem parte do contrato com o Studio.
- `referencia/campos-cabecalho.md`

Leia também o código atual do compilador antes de mudar: `src/lib/irroba-blocks/compiler/`.

## Escopo (só estes arquivos)
- `compiler/sections/header.ts` (`renderHeader` no DOM LIME), `compiler/sections/announcement.ts` (tarja como `.overlineModule` dentro do header) e `compiler/document.ts` (a tarja deixa de ser renderizada fora; classes do body por página).
- `compiler/context.ts`: `limeHeaderVars(scope)` gera as declarações `--<nome LIME>-hex`, `--<nome>-opacity` e `--<nome>: color-mix(...)` com `sanitizeCssColor`. URLs de logo passam por `sanitizeUrl`.
- `compiler/css/header.ts` e `compiler/css/header-menus.ts`: port das regras LIME, mobile first, com breakpoint em 1024px. As variáveis da Home ficam em `.common-home` e as das outras páginas em `body:not(.common-home)`. Se o arquivo passar de cerca de 300 linhas, crie `css/header-lime.ts`.
- `compiler/runtime/storefront-ui.ts` e `storefront-core.ts`, apenas o necessário para:
  - `body.scrolled` e `scroll-up`;
  - abrir e fechar o drawer `#categories-content[open]` (botão, fundo, X, Esc);
  - `.dropdown-active` na conta;
  - o marcador `.search__content.show`;
  - trocar as classes do body ao mudar de view;
  - a mensagem `irb-studio:set-page`.
- `compiler/export.ts`: exporta os valores com os nomes de campo LIME (tabela A.5).
- Testes: `src/lib/__tests__/compiler.test.ts` e o snapshot golden. Cubra o grid de cada layout, as variáveis `--headerContent-*`, a tarja dentro do header, as subcategorias, `filled`, o gradiente, o logo de interação e o escopo Home/demais.

**Não mexa** em `runtime/inspector.ts`, que pertence ao agente lime-studio-ui, nem em componentes React.

## Regras
- O DOM e as classes seguem o LIME. Os IDs `irb-*` listados no contrato B continuam existindo.
- Nenhum valor do blueprint entra em HTML ou CSS sem sanitizar.
- Use os tokens do LIME (spacing, raio) como variáveis próprias no CSS do preview. Não dependa do `core.min.css` da Irroba.
- Rode `npm run typecheck`, `npm run lint` e `npx vitest run`. Não rode `next dev` ou `next build`.
- Para conferir o HTML, gere um documento de exemplo pelo próprio compilador num teste ou script em `/tmp` e abra o arquivo, sem servidor.
- Commits `feat(compilador): ...`. Sem push.

## Resposta final
Liste os arquivos tocados, o que ficou idêntico ao LIME, o que ficou aproximado e por quê, e as mudanças de DOM ou seletor que o agente de Studio precisa saber (devem ser zero além do contrato).
