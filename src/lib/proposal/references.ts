/** Referências: links do usuário, filtro do que a busca pode trazer e conferência da origem. */
import { normalizeStoreUrl } from "@/lib/format/inputs";
import type { References } from "./schemas";

export const MAX_INFORMED = 6;
export const MAX_SEARCHED = 10;
/** Quantas páginas capturar por rodada de busca. */
export const TARGET_CAPTURES = 5;

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

// Não são loja própria nem site de marca: não há home para estudar
const NOT_A_SITE =
  /(^|\.)(instagram|facebook|tiktok|youtube|pinterest|twitter|x|linkedin|google|bing|wikipedia|mercadolivre|mercadolibre|shopee|amazon|magazineluiza|americanas|aliexpress|shein|reclameaqui|elo7|enjoei|whatsapp|linktr)\.[a-z.]+$|(^|\.)(wa\.me|linktr\.ee|youtu\.be|bit\.ly|vertexaisearch\.cloud\.google\.com)$/i;

const LINK = /(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s,;]*)?/gi;

export function isUsableReference(url: string, storeUrl: string): boolean {
  const h = hostOf(url);
  return Boolean(h) && h !== hostOf(storeUrl) && !NOT_A_SITE.test(h);
}

/** Links dentro do texto "Lojas que o cliente admira"; o que sobra são nomes, que ajudam a busca. */
export function parseAdmired(text: string | undefined, storeUrl: string): { urls: string[]; names: string } {
  const urls: string[] = [];
  const names = (text ?? "").replace(LINK, (raw) => {
    const url = normalizeStoreUrl(raw.replace(/[).\]]+$/, ""));
    if (!url) return raw;
    if (isUsableReference(url, storeUrl) && !urls.some((u) => hostOf(u) === hostOf(url))) urls.push(url);
    return " ";
  });
  return { urls: urls.slice(0, MAX_INFORMED), names: names.replace(/\s+/g, " ").replace(/^[\s,;]+|[\s,;]+$/g, "") };
}

export interface FoundSite {
  nome: string;
  url: string;
  tipo: "segmento" | "fora do segmento";
  busca: string;
}

/**
 * "Memória não conta": só passa site que apareceu nas fontes da busca. O Google devolve a fonte
 * como redirecionamento e põe o domínio no título, por isso os dois são olhados.
 */
export function keepVerified(
  found: ReadonlyArray<FoundSite>,
  sources: ReadonlyArray<{ url: string; title?: string }>,
  storeUrl: string,
): Array<FoundSite & { achada_em: string }> {
  const seen = new Set<string>();
  const byHost = new Map<string, string>();
  for (const s of sources) {
    for (const h of [hostOf(s.url), hostOf(`https://${(s.title ?? "").trim()}`)]) if (h && h.includes(".")) byHost.set(h, s.url);
  }
  return found
    .flatMap((f) => {
      const url = normalizeStoreUrl(f.url);
      if (!url || !isUsableReference(url, storeUrl)) return [];
      const h = hostOf(url);
      if (seen.has(h) || !byHost.has(h)) return [];
      seen.add(h);
      return [{ ...f, url, achada_em: `busca: ${f.busca || "sem termo informado"}` }];
    })
    .slice(0, MAX_SEARCHED);
}

export const OUTSIDE = "fora do segmento";

/**
 * Ordem de captura: uma de fora do segmento, as lojas parecidas e, antes de completar a cota,
 * as outras de fora, para a vaga não se perder se a primeira não abrir.
 */
export function captureOrder<T extends { tipo: string }>(list: ReadonlyArray<T>): T[] {
  const outside = list.filter((c) => c.tipo === OUTSIDE);
  const inside = list.filter((c) => c.tipo !== OUTSIDE);
  const slot = TARGET_CAPTURES - 1;
  return [...outside.slice(0, 1), ...inside.slice(0, slot), ...outside.slice(1), ...inside.slice(slot)];
}

/** Junta a nova rodada às referências guardadas; a escolha some se apontar para algo que mudou. */
export function mergeReferences(prev: References | null, next: References, append: boolean): References {
  if (!prev) return next;
  if (!append) return next;
  // Mantém a posição das antigas: os ids R1, R2… da escolha continuam valendo
  const kept = prev.referencias.map((r) => next.referencias.find((n) => !n.erro && hostOf(n.url ?? "") === hostOf(r.url ?? "")) ?? r);
  const old = new Set(prev.referencias.map((r) => hostOf(r.url ?? "")));
  const fresh = next.referencias.filter((r) => !old.has(hostOf(r.url ?? "")));
  const cands = new Map([...prev.candidatas, ...next.candidatas].map((c) => [hostOf(c.url ?? ""), c]));
  return { ...prev, candidatas: [...cands.values()], referencias: [...kept, ...fresh] };
}
