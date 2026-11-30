/**
 * Passo 1 da skill (minerar a identidade): transforma as páginas capturadas em evidência.
 * Funções puras, sem IA: tudo aqui é literal da loja e carrega a página de onde saiu.
 */
import { contrastRatio, parseColorToRgb } from "@/lib/ai/color-utils";
import type { Identity, Photo, StorePromise, Voice } from "./schemas";

export type PageKind = "home" | "categoria" | "produto" | "institucional";

/** O que o navegador mede numa página (ver scraper/identity-extractor). */
export interface RawPage {
  tipo: PageKind;
  url: string;
  titulo: string;
  fundos: Array<[string, number]>;
  textos: Array<[string, number]>;
  fontes: Array<[string, number]>;
  botoes: Array<{ bg: string; color: string }>;
  logo: string;
  menu: string[];
  redes: string[];
  tarja: string;
  linhas: string[];
  imagens: Array<{ src: string; alt: string; w: number; h: number }>;
  links: Array<{ t: string; h: string }>;
}

export const MAX_CANDIDATES = 150;
export const MAX_PHOTOS = 24;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

// Interface do site, não voz da loja
const UI_NOISE =
  /cookies?\b|lgpd|copyright|todos os direitos|©|cnpj|política de privacidade|termos de uso|adicionar ao carrinho|meu carrinho|carrinho vazio|minha conta|fazer login|entrar ou|cadastre-se|criar conta|esqueci|buscar|pesquisar|filtrar|ordenar por|ver mais produtos|carregar mais|javascript|navegador|powered by|desenvolvido por|calcular frete|digite (o )?seu|selecione|indisponível|esgotado|avise-me/i;
const PRICE_LINE = /^(de |por |a partir de )?r\$\s?[\d.,]+|^\d+x de r\$|^\d+% ?off$|^r\$/i;

/** Frases que podem ser voz da loja: literais, com a página de origem, sem repetição. */
export function collectPhraseCandidates(pages: ReadonlyArray<RawPage>): Identity["frasesCandidatas"] {
  const seen = new Set<string>();
  const menu = new Set(pages.flatMap((p) => p.menu).map((m) => clean(m).toLowerCase()));
  // Ficha e institucional primeiro: é onde a loja fala com as próprias palavras
  const rank: Record<PageKind, number> = { institucional: 0, produto: 1, home: 2, categoria: 3 };
  const out: Identity["frasesCandidatas"] = [];
  for (const page of [...pages].sort((a, b) => rank[a.tipo] - rank[b.tipo])) {
    for (const raw of page.linhas) {
      // Parágrafo longo vira frases; cada uma continua literal
      for (const part of raw.length > 220 ? raw.split(/(?<=[.!?])\s+/) : [raw]) {
        const frase = clean(part);
        const key = frase.toLowerCase();
        if (frase.length < 12 || frase.length > 220 || frase.split(" ").length < 3) continue;
        if (seen.has(key) || menu.has(key) || UI_NOISE.test(frase) || PRICE_LINE.test(frase)) continue;
        seen.add(key);
        out.push({ frase, fonte: page.url });
        if (out.length >= MAX_CANDIDATES) return out;
      }
    }
  }
  return out;
}

const money = (s: string) => s.replace(/\s/g, "").replace(/\.(?=\d{3})/g, "").replace(/,00$/, "");

const NO_CONDITION = "grátis sem condição escrita";

const PROMISE_PATTERNS: ReadonlyArray<{ tipo: StorePromise["tipo"]; re: RegExp; valor: (m: RegExpExecArray) => string }> = [
  {
    tipo: "frete",
    re: /frete gr[aá]tis(?:[^.\n|]{0,60}?(?:acima de|a partir de|em compras de|de)\s*(r\$\s?[\d.]+(?:,\d{2})?))?/i,
    valor: (m) => (m[1] ? `grátis acima de ${money(m[1]).toUpperCase()}` : NO_CONDITION),
  },
  { tipo: "parcelas", re: /(?:em )?at[eé]\s*(\d{1,2})\s*x[^.\n|]{0,25}sem juros|(\d{1,2})\s*x[^.\n|]{0,25}sem juros/i, valor: (m) => `${m[1] ?? m[2]}x sem juros` },
  {
    tipo: "pix",
    re: /(\d{1,2}(?:,\d)?)\s*%[^.\n|]{0,30}\bpix\b|\bpix\b[^.\n|]{0,30}?(\d{1,2}(?:,\d)?)\s*%/i,
    valor: (m) => `${m[1] ?? m[2]}% no Pix`,
  },
  { tipo: "cupom", re: /\b[Cc][Uu][Pp][Oo][MmNn]\s*:?\s*["“]?(?!DESCONTO)([A-Z][A-Z0-9]{3,19})\b/, valor: (m) => m[1] },
];

type Occurrence = StorePromise["ocorrencias"][number];

/** Promessas comerciais por lugar. Valores diferentes em lugares diferentes viram conflito. */
export function findPromises(pages: ReadonlyArray<RawPage>): StorePromise[] {
  const byType = new Map<StorePromise["tipo"], Occurrence[]>();
  const add = (line: string, lugar: Occurrence["lugar"], fonte: string) => {
    for (const { tipo, re, valor } of PROMISE_PATTERNS) {
      const m = re.exec(line);
      if (!m) continue;
      const list = byType.get(tipo) ?? [];
      const v = valor(m);
      if (!list.some((o) => o.lugar === lugar && o.valor === v)) {
        list.push({ lugar, valor: v, trecho: clean(line).slice(0, 160), fonte });
      }
      byType.set(tipo, list);
    }
  };
  for (const p of pages) {
    for (const line of p.tarja.split("\n")) add(line, "tarja", p.url);
    const lugar = p.tipo === "produto" ? "ficha" : p.tipo === "institucional" ? "politica" : "tarja";
    const tarja = new Set(p.tarja.split("\n").map(clean));
    for (const line of p.linhas) if (!tarja.has(clean(line))) add(line, lugar, p.url);
  }
  return [...byType].map(([tipo, all]) => {
    // "Frete grátis" solto ao lado da condição, na mesma página, é só o título dela
    const ocorrencias = all.filter(
      (o) => o.valor !== NO_CONDITION || !all.some((x) => x.valor !== NO_CONDITION && x.lugar === o.lugar && x.fonte === o.fonte),
    );
    const values = new Set(ocorrencias.map((o) => o.valor));
    const places = new Set(ocorrencias.map((o) => o.lugar));
    // Cupons diferentes convivem; nos demais tipos, dois valores não podem valer ao mesmo tempo.
    const conflito = tipo !== "cupom" && values.size > 1;
    return { tipo, ocorrencias, situacao: conflito ? "conflito" : places.size > 1 ? "conferida" : "uma-fonte" };
  });
}

const ICON_FONT = /icon|awesome|glyph|symbols|^fa-|swiper|slick/i;

/** Soma contagens de várias páginas e devolve os mais presentes. */
function top(lists: ReadonlyArray<Array<[string, number]>>, n: number): string[] {
  const total = new Map<string, number>();
  for (const list of lists) for (const [k, v] of list) if (k) total.set(k, (total.get(k) ?? 0) + v);
  return [...total].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}

function collectPhotos(pages: ReadonlyArray<RawPage>, logo: string): Photo[] {
  const seen = new Set<string>();
  const out: Photo[] = [];
  for (const p of pages) {
    for (const i of p.imagens) {
      if (i.w < 400 || i.h < 300 || i.src === logo || !/^https?:\/\//i.test(i.src) || /\.svg(\?|$)/i.test(i.src)) continue;
      if (seen.has(i.src)) continue;
      seen.add(i.src);
      out.push({ url: i.src, alt: i.alt.slice(0, 160), pagina: p.url, largura: i.w, altura: i.h });
      if (out.length >= MAX_PHOTOS) return out;
    }
  }
  return out;
}

function findProblems(pages: ReadonlyArray<RawPage>, paginas: Identity["paginas"], fontes: string[], promessas: StorePromise[]): string[] {
  const out: string[] = [];
  for (const b of pages.flatMap((p) => p.botoes)) {
    if (!parseColorToRgb(b.bg) || !parseColorToRgb(b.color)) continue;
    const r = contrastRatio(b.color, b.bg);
    const msg = `Botão com contraste baixo: ${b.color} sobre ${b.bg} (${r}:1; o mínimo é 4.5:1)`;
    if (r < 4.5 && !out.includes(msg)) out.push(msg);
    if (out.length >= 3) break;
  }
  if (fontes.length > 4) out.push(`${fontes.length} fontes diferentes em uso: ${fontes.join(", ")}`);
  const semAlt = pages.flatMap((p) => p.imagens).filter((i) => !i.alt.trim()).length;
  if (semAlt >= 5) out.push(`${semAlt} imagens grandes sem texto alternativo`);
  for (const p of promessas) {
    if (p.situacao === "conflito") out.push(`Promessa de ${p.tipo} diferente entre páginas: ${p.ocorrencias.map((o) => `${o.valor} (${o.lugar})`).join("; ")}`);
  }
  for (const p of paginas) if (p.erro) out.push(`Página não abriu na captura: ${p.url}`);
  return out;
}

export function buildIdentity(
  pages: ReadonlyArray<RawPage>,
  paginas: Identity["paginas"],
  artes: Identity["paleta"]["artes"] = [],
  now = new Date(),
): Identity {
  const logo = pages.find((p) => p.logo)?.logo ?? "";
  const fontes = top(pages.map((p) => p.fontes.filter(([f]) => !ICON_FONT.test(f))), 6);
  const promessas = findPromises(pages);
  const botoes = top(pages.map((p) => p.botoes.map((b): [string, number] => [b.bg, 1])), 5);
  const uniq = (list: string[], n: number) => [...new Set(list.map(clean).filter(Boolean))].slice(0, n);
  return {
    capturadaEm: now.toISOString(),
    paginas,
    paleta: { fundos: top(pages.map((p) => p.fundos), 8), textos: top(pages.map((p) => p.textos), 6), botoes, artes },
    fontes,
    logo,
    menu: uniq(pages.find((p) => p.tipo === "home")?.menu ?? [], 40),
    redes: uniq(pages.flatMap((p) => p.redes), 12),
    promessas,
    fotos: collectPhotos(pages, logo),
    frasesCandidatas: collectPhraseCandidates(pages),
    problemas: findProblems(pages, paginas, fontes, promessas),
  };
}

/**
 * Frases marcadas como "site" precisam existir, iguais, na captura. Devolve as que não existem:
 * é o que impede a IA (ou um PATCH montado à mão) de inventar voz com fonte falsa.
 */
export function inventedPhrases(voice: Voice, identity: Pick<Identity, "frasesCandidatas"> | null): string[] {
  const real = new Set((identity?.frasesCandidatas ?? []).map((c) => `${c.fonte}\n${c.frase}`));
  return voice.frases.filter((f) => f.origem !== "manual" && !real.has(`${f.fonte}\n${f.frase}`)).map((f) => f.frase ?? "");
}

/** Nova captura: mantém o que o usuário escreveu e as frases do site que continuam existindo. */
export function carryOver(prev: Identity | null, next: Identity): Identity {
  if (!prev) return next;
  const classes = new Map(prev.fotos.map((f) => [f.url, f]));
  const decisions = new Map(prev.promessas.map((p) => [p.tipo, p]));
  return {
    ...next,
    desenhoMarca: prev.desenhoMarca || next.desenhoMarca,
    fotos: next.fotos.map((f) => ({ ...f, classe: classes.get(f.url)?.classe, motivo: classes.get(f.url)?.motivo })),
    // A decisão só vale enquanto os valores encontrados forem os mesmos
    promessas: next.promessas.map((p) => {
      const old = decisions.get(p.tipo);
      const key = (x: StorePromise) => [...new Set(x.ocorrencias.map((o) => o.valor))].sort().join("|");
      return old?.decisao && key(old) === key(p) ? { ...p, decisao: old.decisao } : p;
    }),
  };
}
