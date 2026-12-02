/**
 * Memória de gosto (skill-lime, referencias/gosto.md): vereditos do usuário que valem para
 * todas as propostas. "so-uma-loja" fica registrado, mas não vira regra para outra loja.
 * Nunca guarde nome ou dado de lojista aqui.
 */
import type { Prisma, PrismaClient } from "@prisma/client";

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

/** Sem repetidos (mesmo tipo e princípio, sem acento nem maiúscula): vale o primeiro. */
export function uniqueTaste<T extends TasteEntry>(entries: ReadonlyArray<T>): T[] {
  const seen = new Set<string>();
  return entries.filter((e) => {
    const key = `${e.kind}|${foldText(e.principle)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Bloco de prompt com os vereditos gerais. Pedidos de uma loja só não entram. */
export function formatTasteForPrompt(entries: ReadonlyArray<TasteEntry>): string {
  const unique = uniqueTaste(entries);
  const pick = (k: TasteKind) => unique.filter((e) => e.kind === k);
  const fmt = (e: TasteEntry) => `- ${e.principle} ("${e.reason}")`;
  return [
    "GOSTO DO USUÁRIO (vereditos reais; nunca repita o reprovado, repita o princípio aprovado, nunca a forma):",
    "Reprovado:",
    ...pick("reprovado").map(fmt),
    "Aprovado:",
    ...pick("aprovado").map(fmt),
  ].join("\n");
}

type TasteDb = Pick<PrismaClient, "tasteVerdict" | "$transaction">;

/**
 * Semeia a tabela vazia com o gosto.md da skill. Idempotente dentro de uma transação: conta
 * de novo antes de criar. No SQLite a transação interativa do Prisma começa com BEGIN
 * DEFERRED, então duas sementeiras simultâneas podem ler zero antes de uma gravar; a escrita
 * da segunda costuma esbarrar no bloqueio (SQLITE_BUSY), mas isso não é garantido. Por isso a
 * leitura (`loadTaste`, `formatTasteForPrompt`) também tira os repetidos.
 */
export async function seedTaste(tx: Pick<Prisma.TransactionClient, "tasteVerdict">): Promise<void> {
  if ((await tx.tasteVerdict.count()) > 0) return;
  await tx.tasteVerdict.createMany({ data: DEFAULT_TASTE });
}

/** Lê os vereditos, semeando a tabela com o gosto.md da skill na primeira vez. Sem repetidos. */
export async function loadTaste(db: TasteDb): Promise<TasteEntry[]> {
  let rows = await db.tasteVerdict.findMany({ orderBy: { createdAt: "asc" } });
  if (!rows.length) {
    await db.$transaction((tx) => seedTaste(tx));
    rows = await db.tasteVerdict.findMany({ orderBy: { createdAt: "asc" } });
  }
  return uniqueTaste(
    rows
      .filter((r): r is typeof r & { kind: TasteKind } => (TASTE_KINDS as readonly string[]).includes(r.kind))
      .map(({ kind, principle, reason }) => ({ kind, principle, reason })),
  );
}

// ---------------------------------------------------------------------------
// Vazamento de dado do lojista no gosto (o gosto é global e vai para todas as propostas)
// ---------------------------------------------------------------------------

/** O que a proposta sabe da loja e não pode entrar num veredito. */
export interface TasteLeakContext {
  storeName?: string;
  slug?: string;
  sourceUrl?: string;
  /** Títulos dos produtos lidos. */
  produtos?: ReadonlyArray<string>;
  /** Redes da identidade e contatos (URL ou @perfil). */
  redes?: ReadonlyArray<string>;
  /** Frases da voz da loja e as candidatas lidas no site. */
  voz?: ReadonlyArray<string>;
  /** Telefone, WhatsApp e e-mail da loja. */
  contatos?: ReadonlyArray<string>;
  /** Endereço da loja: valem as palavras próprias (nome de rua, bairro, cidade). */
  endereco?: string;
}

/** Palavras do nome que qualquer loja tem: bloqueá-las barraria quase todo princípio. */
const GENERIC_NAME_WORDS = new Set(["loja", "lojas", "store", "shop", "oficial", "online", "brasil", "moda", "modas", "casa", "comercio", "virtual", "boutique"]);
const VOICE_RUN = 5;
/** Palavras de endereço que qualquer texto pode ter. */
const GENERIC_ADDRESS_WORDS = new Set([
  "rua", "avenida", "alameda", "travessa", "rodovia", "estrada", "praca", "largo", "via", "centro", "bairro", "jardim", "vila", "parque",
  "sala", "loja", "andar", "bloco", "conjunto", "numero", "galeria", "shopping", "cidade", "estado", "brasil", "norte", "sul", "leste",
  "oeste", "santa", "santo", "sao", "nossa", "senhora", "doutor", "professor", "general", "coronel", "presidente", "dom", "das", "dos",
  "esquina", "proximo", "frente", "fundos", "casa", "terreo", "industrial", "comercial", "distrito", "zona", "rural", "nova", "novo",
]);

/** Sem acento, minúsculo, só letras, números e espaço. */
export function foldText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9@]+/g, " ")
    .trim();
}

const words = (s: string) => foldText(s).split(" ").filter(Boolean);
const containsPhrase = (hay: string, needle: string) => Boolean(needle) && ` ${hay} `.includes(` ${needle} `);

function hostOf(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** "@perfil" de uma URL de rede (instagram.com/perfil) ou de um "@perfil" solto. */
function handleOf(raw: string): string {
  const at = /@([a-z0-9_.]{2,})/i.exec(raw);
  if (at) return at[1].toLowerCase();
  if (!/[/.]/.test(raw)) return raw.trim().toLowerCase();
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return (u.pathname.split("/").filter(Boolean)[0] ?? "").toLowerCase();
  } catch {
    return "";
  }
}

const PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i, "e-mail"],
  [/\bhttps?:\/\/\S+|\bwww\.\S+|\b[a-z0-9-]+\.(?:com|net|org|store|shop|io|app|site|loja)(?:\.[a-z]{2})?\b/i, "endereço"],
  [/(?:^|[\s(])@[a-z0-9_.]{2,}/i, "@perfil"],
  [/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/, "CNPJ"],
  [/(?:\+?55\s?)?\(?\b\d{2}\)?\s?9?\d{4}[-.\s]?\d{4}\b/, "telefone"],
];

/**
 * Termos do lojista que aparecem no texto (vazio: pode ir para o gosto). Compara sem acento
 * e sem maiúscula: nome da loja e suas palavras de 4+ letras, slug, host e marca do site,
 * URL, e-mail, @perfil, telefone, CNPJ, nomes de produto, redes e 5 palavras seguidas da voz.
 */
export function tasteLeaks(text: string, ctx: TasteLeakContext): string[] {
  const out = new Set<string>();
  const folded = foldText(text);
  if (!folded) return [];

  for (const [re, label] of PATTERNS) {
    const m = re.exec(text);
    if (m) out.add(`${label} ${m[0].trim()}`);
  }

  const name = foldText(ctx.storeName ?? "");
  if (name && containsPhrase(folded, name)) out.add(ctx.storeName!.trim());
  for (const w of words(ctx.storeName ?? "")) {
    if (w.length >= 4 && !GENERIC_NAME_WORDS.has(w) && containsPhrase(folded, w)) out.add(w);
  }

  const host = hostOf(ctx.sourceUrl);
  const brand = host.split(".")[0] ?? "";
  const compact = folded.replace(/\s+/g, "");
  // Marca do domínio: junta ("gatofeliz") só a partir de 6 letras, para não pegar pedaço de palavra
  if (brand.length >= 4 && !GENERIC_NAME_WORDS.has(brand) && (containsPhrase(folded, brand) || (brand.length >= 6 && compact.includes(brand)))) out.add(brand);
  if (host && folded.includes(foldText(host))) out.add(host);
  const slug = foldText((ctx.slug ?? "").replace(/-[a-z0-9]{4,}$/i, ""));
  if (slug.length >= 4 && containsPhrase(folded, slug)) out.add(slug);

  for (const p of ctx.produtos ?? []) {
    const t = foldText(p);
    if (t.length >= 6 && t.includes(" ") && containsPhrase(folded, t)) out.add(p.trim());
  }

  for (const r of ctx.redes ?? []) {
    const h = handleOf(r).replace(/[^a-z0-9]/g, "");
    if (h.length >= 4 && !GENERIC_NAME_WORDS.has(h) && (containsPhrase(folded, h) || (h.length >= 6 && compact.includes(h)))) out.add(`@${h}`);
  }

  const digits = text.replace(/\D/g, "");
  for (const c of ctx.contatos ?? []) {
    const d = c.replace(/\D/g, "");
    const f = foldText(c);
    if (d.length >= 8 && digits.includes(d.slice(-8))) out.add(`contato ${c.trim()}`);
    else if (c.includes("@") && f.length >= 6 && folded.includes(f)) out.add(`contato ${c.trim()}`);
  }

  for (const w of words(ctx.endereco ?? "")) {
    if (w.length >= 5 && !/^\d+$/.test(w) && !GENERIC_ADDRESS_WORDS.has(w) && containsPhrase(folded, w)) out.add(`endereço da loja "${w}"`);
  }

  const textRuns = new Set<string>();
  const tw = words(text);
  for (let i = 0; i + VOICE_RUN <= tw.length; i++) textRuns.add(tw.slice(i, i + VOICE_RUN).join(" "));
  if (textRuns.size) {
    for (const f of ctx.voz ?? []) {
      const fw = words(f);
      for (let i = 0; i + VOICE_RUN <= fw.length; i++) {
        const run = fw.slice(i, i + VOICE_RUN).join(" ");
        if (textRuns.has(run)) {
          out.add(`frase da loja "${run}"`);
          break;
        }
      }
    }
  }
  return [...out];
}
