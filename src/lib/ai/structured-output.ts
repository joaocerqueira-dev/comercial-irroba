/**
 * Leitura tolerante do que a IA devolve e diagnóstico quando nada pôde ser lido.
 * - `parseJsonLoose`: JSON com cercas, texto antes/depois e vírgulas finais; nunca joga exceção.
 * - `extractDelimitedBlocks`: HTML fora do JSON, entre `<<<NOME X>>>` e `<<<FIM X>>>`, para
 *   que aspas e quebras de linha do HTML não precisem de escape.
 * - `logUnreadable`: registra no servidor o fim da resposta e o `finishReason` (sem chave nem prompt).
 */
import { extractJsonObject } from "./architect";
import { jsonPart } from "./reference-scout";

/** O que interessa do resultado do `generateText`. */
export interface AiTextOutcome {
  text: string;
  finishReason?: string;
  usage?: unknown;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function tryParse(s: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(s);
    return isObject(v) ? v : null;
  } catch {
    return null;
  }
}

/** Primeiro objeto `{...}` completo do texto, contando chaves fora de strings. */
function firstBalancedObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return text.slice(start, i + 1);
  }
  return null;
}

/** Tira vírgulas antes de `}` ou `]`, sem mexer no que está dentro de strings. */
export function removeTrailingCommas(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (inString) {
      out += c;
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    if (c === ",") {
      let j = i + 1;
      while (j < json.length && /\s/.test(json[j])) j++;
      if (json[j] === "}" || json[j] === "]") continue;
    }
    out += c;
  }
  return out;
}

/** Conteúdo da primeira cerca de código (```json ... ```), se houver. */
function fencedPart(text: string): string | null {
  const m = /```[a-z]*\s*\n?([\s\S]*?)```/i.exec(text);
  return m ? m[1].trim() : null;
}

/**
 * Objeto JSON da resposta, tentando em ordem: o recorte do primeiro `{` ao último `}`, o
 * conteúdo da cerca de código, o primeiro objeto balanceado; cada um também sem vírgulas
 * finais. Nada lido devolve null.
 */
export function parseJsonLoose(raw: string): Record<string, unknown> | null {
  const text = typeof raw === "string" ? raw : "";
  try {
    const v: unknown = extractJsonObject(jsonPart(text));
    if (isObject(v)) return v;
  } catch {
    /* tenta os outros recortes */
  }
  const fenced = fencedPart(text);
  const candidates = [fenced, fenced ? jsonPart(fenced) : null, fenced ? firstBalancedObject(fenced) : null, jsonPart(text), firstBalancedObject(text)];
  for (const c of candidates) {
    if (!c) continue;
    const v = tryParse(c) ?? tryParse(removeTrailingCommas(c));
    if (v) return v;
  }
  return null;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Marcador de início de um bloco delimitado, como a IA deve escrever. */
export const blockStart = (tag: string, id: string) => `<<<${tag} ${id}>>>`;
export const blockEnd = (id: string) => `<<<FIM ${id}>>>`;

/** Tira uma cerca de código que a IA tenha posto em volta do HTML. */
const unfence = (s: string) => s.trim().replace(/^```[a-z]*\s*\n?/i, "").replace(/\n?\s*```$/i, "").trim();

/**
 * Blocos `<<<TAG X>>> ... <<<FIM X>>>` por id (em maiúsculas). Só entram blocos fechados:
 * um bloco sem o fim (resposta cortada) fica de fora.
 */
export function extractDelimitedBlocks(raw: string, tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = new RegExp(`<<<\\s*${escapeRe(tag)}\\s+([A-Za-z0-9_-]+)\\s*>>>([\\s\\S]*?)<<<\\s*FIM\\s+\\1\\s*>>>`, "gi");
  for (const m of (typeof raw === "string" ? raw : "").matchAll(re)) {
    const id = m[1].toUpperCase();
    const body = unfence(m[2]);
    if (body && !(id in out)) out[id] = body;
  }
  return out;
}

/** O texto sem os blocos delimitados (fechados ou não), para ler o JSON que sobra. */
export function withoutDelimitedBlocks(raw: string, tag: string): string {
  const t = escapeRe(tag);
  const closed = new RegExp(`<<<\\s*${t}\\s+([A-Za-z0-9_-]+)\\s*>>>[\\s\\S]*?<<<\\s*FIM\\s+\\1\\s*>>>`, "gi");
  const rest = (typeof raw === "string" ? raw : "").replace(closed, "\n");
  // Bloco aberto e não fechado (resposta cortada): some do marcador até o fim
  const open = new RegExp(`<<<\\s*${t}\\s+[A-Za-z0-9_-]+\\s*>>>`, "i").exec(rest);
  return open ? rest.slice(0, open.index) : rest;
}

/** Resposta cortada pelo limite de tokens. */
export const wasTruncated = (finishReason: string | undefined) => finishReason === "length";

/**
 * Diagnóstico no log do servidor quando a resposta não pôde ser lida. Só metadados e as
 * pontas do texto da IA: nunca a chave nem o prompt.
 */
export function logUnreadable(
  label: string,
  ai: { provider: string; modelId: string },
  outcome: AiTextOutcome,
): void {
  const text = outcome.text ?? "";
  console.error(`[${label}] resposta ilegível`, {
    provider: ai.provider,
    model: ai.modelId,
    finishReason: outcome.finishReason ?? "desconhecido",
    tamanho: text.length,
    usage: outcome.usage,
    inicio: text.slice(0, 300),
    fim: text.length > 300 ? text.slice(-200) : "",
  });
}

/** Mensagens ao usuário quando a IA respondeu, mas nada pôde ser lido. */
export const TRUNCATED_MESSAGE = "a resposta da IA ficou longa demais e foi cortada antes do fim";
export const BAD_FORMAT_MESSAGE = "a IA respondeu fora do formato combinado e a resposta não pôde ser lida";
