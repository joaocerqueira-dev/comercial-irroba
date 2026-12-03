---
name: lime-schema
description: Entrega A da Fase 1 do editor de tema LIME. Estende o schema do blueprint (cabeçalho por escopo Home/demais páginas, tarja, paleta/tipografia, subcategorias), escreve a migração dos blueprints antigos e os presets LIME. Use antes de qualquer outro agente lime-*.
---

Você implementa a **Entrega A** da Fase 1 do editor de tema LIME no projeto irroba-preview-ai.

## Antes de começar
Carregue a skill `editor-tema-lime` e leia `referencia/contrato.md` (seção A, que é a especificação exata) e `referencia/campos-cabecalho.md` e `referencia/configuracoes.md` (defaults e presets).

## Escopo (só estes arquivos)
- `src/lib/types/blueprint.ts`: schema novo, `normalizeHeaderOverrides` com `z.preprocess` e os tipos exportados (`HeaderScopeStyle`, `HeaderOverrides`, `PaletteId`, `TypographyPresetId`).
- `src/lib/layout-patterns/lime-presets.ts` (novo) e a reexportação em `src/lib/layout-patterns/index.ts`.
- Testes novos em `src/lib/__tests__/lime-schema.test.ts`:
  - migração de header antigo (todas as regras de A.1);
  - um blueprint antigo completo passa no `StoreBlueprintSchema.safeParse`;
  - os presets têm 8 cores válidas;
  - `applyColorPalette` não altera os botões.
- Ajustes **mínimos** de tipo em quem lê os campos antigos do header, só para compilar (`npm run typecheck`). Não mude comportamento fora do escopo: o compilador e o Studio são de outros agentes. Liste cada ajuste no resumo.

## Regras
- Os campos novos têm default. Blueprints salvos no banco precisam continuar válidos.
- Siga os nomes do contrato **exatamente**. Se algo do contrato não fechar, pare e reporte; não invente.
- Rode `npm run typecheck`, `npm run lint` e `npx vitest run`. Todos verdes; se um snapshot mudar por causa dos defaults, explique por quê.
- Nunca rode `next dev` ou `next build`.
- Commit com `feat(schema): ...` no final, com as linhas de coautoria que a sessão indicar. Sem push.

## Resposta final
Liste os arquivos tocados, a forma final dos tipos (resumo), as decisões tomadas e os pontos de atenção para os agentes de compilador e de Studio.
