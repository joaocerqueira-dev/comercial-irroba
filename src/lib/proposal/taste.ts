/**
 * Memória de gosto (skill-lime, referencias/gosto.md): vereditos do usuário que valem para
 * todas as propostas. "so-uma-loja" fica registrado, mas não vira regra para outra loja.
 * Nunca guarde nome ou dado de lojista aqui.
 */
import type { PrismaClient } from "@prisma/client";

export const TASTE_KINDS = ["aprovado", "reprovado", "so-uma-loja"] as const;
export type TasteKind = (typeof TASTE_KINDS)[number];

export interface TasteEntry {
  kind: TasteKind;
  principle: string;
  reason: string;
}

/** Conteúdo do gosto.md em 25/11/2026, usado para semear a tabela vazia. */
export const DEFAULT_TASTE: TasteEntry[] = [
  { kind: "reprovado", principle: "Seções tímidas e genéricas; atalhos pequenos, FAQ simples e passos simples sozinhos não bastam", reason: "muito tímido… tudo meio fraquinho" },
  { kind: "reprovado", principle: "Componentes que o Lime não tem: busca aberta no cabeçalho, tarja com várias mensagens ao mesmo tempo, ☰ no desktop", reason: "use os layouts reais" },
  { kind: "reprovado", principle: "Linha decorativa antes ou ao redor de frases, eyebrows, títulos e rótulos (::before/::after com traço)", reason: "a linha que você coloca antes da frase, não pode ter isso" },
  { kind: "reprovado", principle: "Copiar a forma da referência em vez do mecanismo", reason: "não era para copiar, era só para se inspirar" },
  { kind: "reprovado", principle: "Cara de genérica e de IA: blocos de biblioteca, fonte de título tímida, página toda branca, fotos pequenas em grade, quase nenhum movimento", reason: "achei meio genérico e com cara de IA" },
  { kind: "reprovado", principle: "Fraunces sobre fundo creme, palavra do título em itálico colorido, frases genéricas com pergunta retórica", reason: "muita cara de IA ainda, principalmente nas fontes, letras, estilo de escrita" },
  { kind: "reprovado", principle: "Foto de produto recortada em forma (arco) sobre painel de cor chapada que compete com a paleta", reason: "ficou as fotos estranhas com essas recortadas, as cores também não combinaram" },
  { kind: "reprovado", principle: "Interação decorativa sem função clara: todo bloco interativo diz o que fazer e devolve algo útil", reason: "eu cliquei e não entendi" },
  { kind: "reprovado", principle: "Foto de produto que não combina com a paleta do bloco", reason: "as imagens estão um pouco divergentes com as paletas de cores" },
  { kind: "reprovado", principle: "Chips arredondados com borda translúcida sobre foto; subcategorias viram lista de texto com filete fino", reason: "isso daqui tá com muita cara de IA" },
  { kind: "reprovado", principle: "Troca de cor no hover; hover só com movimento e cores de link fixadas", reason: "deixa sem, inclusive do azul" },
  { kind: "reprovado", principle: "Propostas parecidas entre si, sempre com bloco de categoria; vale para o esqueleto inteiro", reason: "todas as migrações de tema Lime estão sendo MUITO parecidas" },
  { kind: "reprovado", principle: "Abertura com cor chapada entre fotos, faixa amarela de condições, painéis por linha, kits em foto e cor chapada, loja física ao lado de endereço", reason: "a única coisa que eu gostei foi esse daqui, os demais não gostei" },
  { kind: "aprovado", principle: "Objeto real do ofício transformado em interface (ex.: fita métrica no guia de tamanho)", reason: "é uma coisa mais inovadora, é esse tipo de coisa que eu quero" },
  { kind: "aprovado", principle: "Imagens maiores e vitrines alternando ritmo", reason: "adicionou imagens maiores, legal" },
  { kind: "aprovado", principle: "Capturar a essência da marca: cor de campanha medida na arte e tipografia próxima à das campanhas", reason: "gostei da direção, principalmente as cores" },
  { kind: "aprovado", principle: "Escolha pela cor: painéis por tom real do produto levando à busca, no lugar de categorias vazias", reason: "eu gostei bastante do escolha pela cor" },
  { kind: "aprovado", principle: "Imagem forte na abertura, display grande com atitude, faixas claras e escuras alternando, blocos de 100% e 1280px, listas em tamanhos diferentes, um movimento ligado ao ofício", reason: "não quero copiar aquelas, mas bonitos iguais" },
  { kind: "aprovado", principle: "Produto real inteiro, escolha que muda a foto e termina em compra (look completo com troca de cor); a forma tem de ser outra", reason: "único bloco aprovado da home" },
  { kind: "so-uma-loja", principle: "Categoria em painéis grandes que crescem no hover", reason: "pedido de uma loja; virou fórmula e foi reprovado depois" },
  { kind: "so-uma-loja", principle: "Abertura em Conteúdo HTML quando a loja tem banners: perguntar antes de trocar o Banner v2", reason: "coloca um banner normal aqui, não vamos por html" },
  { kind: "so-uma-loja", principle: "Benefícios também carregam a identidade (textura, cor, movimento discreto)", reason: "uma personalidade melhor, buscando até as cores da loja" },
];

/** Bloco de prompt com os vereditos gerais. Pedidos de uma loja só não entram. */
export function formatTasteForPrompt(entries: ReadonlyArray<TasteEntry>): string {
  const pick = (k: TasteKind) => entries.filter((e) => e.kind === k);
  const fmt = (e: TasteEntry) => `- ${e.principle} ("${e.reason}")`;
  return [
    "GOSTO DO USUÁRIO (vereditos reais; nunca repita o reprovado, repita o princípio aprovado, nunca a forma):",
    "Reprovado:",
    ...pick("reprovado").map(fmt),
    "Aprovado:",
    ...pick("aprovado").map(fmt),
  ].join("\n");
}

type TasteDb = Pick<PrismaClient, "tasteVerdict">;

/** Lê os vereditos, semeando a tabela com o gosto.md da skill na primeira vez. */
export async function loadTaste(db: TasteDb): Promise<TasteEntry[]> {
  let rows = await db.tasteVerdict.findMany({ orderBy: { createdAt: "asc" } });
  if (!rows.length) {
    await db.tasteVerdict.createMany({ data: DEFAULT_TASTE });
    rows = await db.tasteVerdict.findMany({ orderBy: { createdAt: "asc" } });
  }
  return rows
    .filter((r): r is typeof r & { kind: TasteKind } => (TASTE_KINDS as readonly string[]).includes(r.kind))
    .map(({ kind, principle, reason }) => ({ kind, principle, reason }));
}
