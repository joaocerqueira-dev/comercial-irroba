---
name: editor-tema-lime
description: Referência do editor de tema da Irroba (Tema LIME) e do cabeçalho LIME para a Fase 1 do Studio (painel Cabeçalho + tela Configurações). Carregue antes de mexer no schema do cabeçalho, no compilador do header, na tarja, no painel flutuante, na tela Configurações ou ao comparar o preview com o LIME real.
---

# Editor de tema LIME no Studio — Fase 1

## Objetivo
1. O consultor deve ter **dentro do Studio** (`/studio/[id]`) as funções do editor de tema da Irroba.
2. O **cabeçalho compilado** (`src/lib/irroba-blocks/compiler`) deve ficar **visual e funcionalmente igual ao LIME**.

Esta referência saiu da análise da loja `tessjbaf.irroba.com.br/aps` (editor `design/template/editor`, tela `design/template/settings`) e do CSS `https://cdn.irroba.com.br/catalog/view/theme/_lime/stylesheet/stylesheet.min.css`. Não é preciso reanalisar a Irroba.

## Escopo da Fase 1
- **Dentro:** cabeçalho (DOM, CSS, comportamento, painel "Cabeçalho"), tarja (overline), tela **Configurações** (paleta, fonte, arredondamento, botões, layout do cabeçalho) e a barra no modelo Irroba com **Voltar, Tema, Configurações**, seletor de página (Página Inicial / Produto) e Desktop/Tablet/Mobile.
- **Fora (não implementar):** Restaurar, Ajuda/tour, chip "LIME" (nome do tema e última edição), Layout de Preços, tela Código (CSS/JS livres), sobrescrita por breakpoint e os painéis dos outros componentes.

## Arquivos de referência (leia o que for do seu trabalho)
- `referencia/campos-cabecalho.md`: todos os campos do painel Cabeçalho e da Tarja, com nome LIME, tipo, opções, default e ajuda "Como configurar".
- `referencia/comportamento-css.md`: DOM, grids, breakpoints, estado de interação, rolagem, `filled`, logo, subcategorias e drawer, com regras CSS literais do LIME.
- `referencia/configuracoes.md`: a tela Configurações (paletas, tipografias e demais opções, com valores exatos).
- `referencia/contrato.md`: **o contrato entre os agentes**. Nomes do schema, seletores do DOM que o inspector usa e mensagens. Siga-o à risca; mudanças nele passam pela sessão principal.
- `referencia/checklist-visual.md`: o roteiro de conferência no navegador.

## Regras do projeto (obrigatórias)
- **Nunca** rode `next dev`, `next build` ou `npm run dev/build` na pasta principal do repo. O usuário usa a porta 3000 e as pastas dividem `.next`. Para ver o app, use uma worktree ou cópia e outra porta.
- O PC tem pouca RAM (7,6 GB): não abra vários servidores ao mesmo tempo.
- Valide com `npm run typecheck`, `npm run lint` e `npx vitest run` no diretório em que você está trabalhando.
- Commits só na sua branch, com mensagens no padrão do repo (`feat(escopo): ...`, em português). **Sem push, PR ou merge**: a sessão principal integra.
- Mexa **só nos arquivos do seu escopo** (definido no seu agente). Se precisar mudar algo fora dele, pare e reporte o que e por quê.
- Blueprints já salvos no banco precisam continuar abrindo. Campo novo é opcional ou tem `.default()`, e há migração dos campos antigos.
- Toda cor, URL ou fonte vinda do blueprint passa pelos sanitizadores de `src/lib/irroba-blocks/sanitize.ts` antes de entrar em HTML ou CSS.
- Textos da interface em português do Brasil, com os rótulos iguais aos da Irroba.
