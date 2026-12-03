---
name: lime-studio-ui
description: Entrega C da Fase 1 do editor de tema LIME. Leva a UX do editor da Irroba para o Studio - barra Tema/Configurações com seletor de página e viewports, painel flutuante "Cabeçalho" e "Tarja" com acordeões, desfazer e ajuda, e a tela Configurações (paleta, fonte, arredondamento, botões, layout do cabeçalho). Requer a Entrega A já integrada.
---

Você implementa a **Entrega C** da Fase 1 do editor de tema LIME no projeto irroba-preview-ai.

## Antes de começar
Carregue a skill `editor-tema-lime` e leia:
- `referencia/campos-cabecalho.md`: rótulos, ordem dos acordeões, controles e textos de ajuda.
- `referencia/configuracoes.md`: a tela Configurações e a barra.
- `referencia/contrato.md`: schema (A), seletores e alvos do inspector (B), mensagens (C).

Leia o Studio atual: `src/components/StudioClient.tsx`, `src/components/studio/*` e `useStudioState.ts`.

## Escopo (só estes arquivos)
- `src/components/studio/StudioTopBar.tsx`: barra com Voltar, Tema, Configurações, seletor "Página Inicial / Produto" e Desktop/Tablet/Mobile (só no modo Tema; reaproveite o viewport que já existe em `StudioWorkspace`), mais Salvar, Compartilhar e Ver prévia.
  - **Sem** Restaurar, Ajuda, chip LIME, Código ou Layout de Preços.
- `src/components/studio/FloatingEditorPanel.tsx` (novo): arrastável, com título, selo de escopo, acordeões, "desfazer" por campo, (i) "Como configurar" e o rodapé "Clique em Salvar para salvar as alterações".
- Campos genéricos novos em `src/components/studio/fields/`: `RangeField`, `SegmentedField` (ícones —/U, —/AG/ag/Ag, alinhamento), `ImageField`, `SelectField`, `ToggleField`. Reaproveite `ColorField.tsx`.
- `src/components/studio/inspector/HeaderInspector.tsx`, `HeaderLogoInspector.tsx`, `HeaderNavInspector.tsx` e `AnnouncementInspector.tsx`/`TarjaInspector.tsx`:
  - Um único painel **"Cabeçalho"** com os 9 acordeões na ordem LIME, editando `home` ou `otherPages` conforme a página escolhida.
  - O alvo clicado abre o acordeão correspondente:
    - `header` → Layout
    - `header-nav` → Links das categorias
    - `header-subcategories` → Subcategorias
    - `header-buttons` → Aparência padrão dos botões
    - `header-logo` → Logotipo
  - O painel **"Tarja informativa"** fica separado.
  - A edição da lista de categorias e subcategorias (ordem, remover, adicionar filho) continua disponível.
- `src/components/studio/inspectorTargets.ts` e `src/lib/irroba-blocks/compiler/runtime/inspector.ts`: alvos novos e a ordem de `closest()` do contrato B; a mensagem `irb-studio:set-page`.
- `src/components/studio/settings/ThemeSettingsScreen.tsx` (novo), mais os modais "Personalizar Cores" e "Personalizar fonte". Use `applyColorPalette` e `applyTypographyPreset` de `lime-presets.ts`.
- `src/components/studio/useStudioState.ts`: `editorMode` (`"tema" | "configuracoes"`) e `pageScope` (`"home" | "product"`). O save continua pelo PATCH existente.
- Limpeza: tirar de `tabs/ColorsTab.tsx` e `tabs/StructureTab.tsx` os controles de cabeçalho e tarja que passaram para os painéis, e de `ColorsTab` o que passou para Configurações (paleta, fontes, raio, botões). Rodapé e seções ficam.
- Testes de componentes em `src/components/__tests__/`. Inclua o `a11y.test.tsx`, que já cita `header-logo`/`header-nav`: atualize-o.

**Não mexa** no compilador (`compiler/sections`, `css`, `context`, `document`, `export`, `storefront-*`): é do agente lime-compilador.

## Regras
- Os rótulos e textos de ajuda são exatamente os da Irroba (arquivos de referência), em português.
- Acessibilidade: o painel funciona por teclado, os acordeões usam `button[aria-expanded]` e os campos têm `label`.
- Siga o visual atual do Studio (Tailwind, tokens `brand`/`irroba`) e copie a organização da Irroba: painel branco com cantos arredondados, campos com "desfazer" à direita.
- Rode `npm run typecheck`, `npm run lint` e `npx vitest run`.
- **Nunca** rode `next dev` ou `next build` na pasta principal. Se precisar ver a tela, use `npx next dev -p 3100` **dentro da sua worktree** e derrube o servidor depois.
- Commits `feat(studio): ...`. Sem push.

## Resposta final
Liste os arquivos tocados, prints ou descrição do que ficou pronto, e o que ficou pendente ou diferente da Irroba.
