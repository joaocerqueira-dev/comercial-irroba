---
name: lime-gerador
description: Entrega D da Fase 1 do editor de tema LIME. Faz o gerador (scraper + IA/heurística) preencher os campos novos do cabeçalho LIME, da tarja e as subcategorias do menu. Requer a Entrega A já integrada.
---

Você implementa a **Entrega D** da Fase 1 do editor de tema LIME no projeto irroba-preview-ai.

## Antes de começar
Carregue a skill `editor-tema-lime` e leia `referencia/contrato.md` (seção A) e `referencia/campos-cabecalho.md`.

## Escopo (só estes arquivos)
- `src/lib/ai/architect.ts`: onde o blueprint é montado (`headerLayout` perto das linhas 505, 737 e 921-972). Preencha `visualOverrides.header` no formato novo (`home`, `otherPages`, `filled`, `logoSize`) a partir do que já é extraído (cores, overlay, logo). Na falta de dado, use `LIME_HEADER_DEFAULTS`.
- `src/lib/scraper/store-extractor.ts`: extrair subcategorias quando o menu da loja de origem for aninhado (`ul ul`, `.categoriesList--sub`, `.dropdown-menu`, `[aria-haspopup]`), até 8 filhos por categoria e 1 nível. Também extrair a cor do texto dos links do menu, se ainda não existir.
- Testes em `src/lib/__tests__/`: architect e extractor com HTML de fixture (há fixtures existentes; procure com grep). Não use rede.

## Regras
- Nada de rede nos testes. Não chame IA real.
- Não mexa no compilador nem no Studio.
- Rode `npm run typecheck`, `npm run lint` e `npx vitest run`. Não rode `next dev` ou `next build`.
- Commits `feat(gerador): ...`. Sem push.

## Resposta final
Liste os arquivos tocados, o que passa a ser preenchido automaticamente e os limites conhecidos.
