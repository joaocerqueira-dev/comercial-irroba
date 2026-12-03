# irroba-preview-ai

Gerador de prévia LIME para prospects (Studio + link público).
Fluxo: `URL → scraper → architect (IA/heurística) → blueprint (Zod) → SQLite → compilador → /render + export`.

## Arquitetura
- **Stack:** Next.js 15 (App Router), React 19, TypeScript, Prisma/SQLite, Playwright, AI SDK, Vitest.
- **Mapa:**
  - `src/app/` — rotas, páginas e APIs
  - `src/lib/irroba-blocks/compiler/{sections,css,runtime}` — compilador de blocos LIME
  - `src/lib/{scraper,ai,layout-patterns,net,security,previews,auth}` — domínio e integrações
  - `src/components/studio/` — UI do Studio
  - `src/middleware.ts`, `prisma/`, `deploy/homolog/`, `docs/`

## Comandos essenciais
- **Setup:** `npm ci`, `npx playwright install chromium`, `npm run db:push`
- **Dev/Testes:** `npm run dev`, `npm test`, `npx vitest run <arquivo>`, `npx vitest run -u`
- **Qualidade/Build:** `npm run lint`, `npx tsc --noEmit`, `npm run format`, `npm run build`
- **Manutenção/Deploy:** `npm run captures:gc [-- --apply]`, `docker compose`, `deploy/homolog/deploy.sh`
- **Notas:** CI roda `tsc`, `lint`, `test` e build Docker. Use `PLAYWRIGHT_NO_SANDBOX=1` em WSL/CI. Testes E2E são pulados silenciosamente se o Chromium não abrir.

## Regras do projeto
- Validar alterações com `npx tsc --noEmit`, `npm run lint` e `npx vitest run`.
- Commits em pt-BR no padrão `tipo(escopo): mensagem`. Nunca fazer `push`, abrir PR ou merge sem pedido explícito.
- Manter retrocompatibilidade com blueprints antigos. Sempre sanitizar cor, URL e fonte.
- Textos de interface ao usuário em pt-BR.

## Economia de tokens

### Entrada (ferramentas e RTK)
- Preferir `Grep`/`Glob` a leituras inteiras; usar `offset`/`limit` em arquivos grandes.
- Não reler arquivos recém-editados; agrupar chamadas independentes em paralelo.
- **RTK** *(válido apenas com o hook ativo no ambiente)*:
  - Tratar saída resumida do Bash como completa; agrupar comandos relacionados.
  - Usar `rtk recall <hash>` se a saída indicar corte.
  - Usar `rtk bypass <cmd>` apenas se a saída vier vazia, embaralhada ou contraditória com o exit code.
  - `npx vitest` é reescrito para `rtk vitest`. `Read`, `Grep` e `Glob` não passam pelo RTK.

### Saída (estilo conciso)
- Resposta primeiro; frases curtas e diretas; sem texto de preenchimento entre chamadas de ferramenta.
- Manter código, caminhos, comandos e erros literais; mostrar apenas diffs mínimos.
- Usar prosa completa em avisos, ações irreversíveis, perguntas ao usuário e textos externos (commits, PRs, docs, UI).

## Subagentes
- **Usar:** varredura ampla (`Explore`), planejamento (`Plan`) ou entregas paralelas em arquivos disjuntos.
- **Não usar:** tarefa pontual ou arquivo já conhecido.
- **Como invocar:** prompt autocontido com caminhos exatos, limite de palavras no relatório, somente leitura em pesquisa e `isolation: worktree` em escrita.
- **Limites:** máx. 3 em paralelo; relatórios resumidos (nunca dumps); apenas o agente principal revisa e integra (subagentes não fazem push).
- **Agentes do projeto:** definições em `.claude/agents/` (`lime-*`, fluxo `A → B/C/D → E`) e skill `editor-tema-lime`.
