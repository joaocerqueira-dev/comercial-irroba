/**
 * Validador antes de mostrar a home ao cliente (port de skill-lime/scripts/validar_entrega.py).
 * Erros barram a entrega; avisos de "sinal de IA" precisam ser corrigidos ou justificados.
 *
 * Fora do port (feito em outras etapas do fluxo): teste HTTP das URLs, imagens locais,
 * slop-lint externo e a conferência de plano/comparação/revisão em disco.
 */
import { contrastRatio, parseColorToRgb } from "@/lib/ai/color-utils";
import { AI_FONTS, SOLO_FONTS, SYSTEM_FONTS } from "./rules/composition";
import { AI_PHRASES } from "./rules/text";
import type { CheckResult } from "./plan-check";

/** Dados da loja que o validador usa (subconjunto do loja.json da skill). */
export interface DeliveryStore {
  prefixo?: string;
  fontes?: { titulo?: string; texto?: string };
  /** Tokens do Lime: `body-background`, `primary-foreground`, `btn-primary-color`… */
  tema?: Record<string, string | undefined>;
}

export interface DeliveryOptions {
  /** Página que vai para o cliente: nenhum TODO nem texto interno visível. */
  cliente?: boolean;
}

export const MIN_CONTRAST = 4.5;

const THEME_PAIRS: ReadonlyArray<[string, string]> = [
  ["body-foreground", "body-background"],
  ["primary-foreground", "primary-background"],
  ["secondary-foreground", "secondary-background"],
  ["neutral-foreground", "neutral-background"],
  ["btn-primary-color", "btn-primary-background"],
  ["btn-secondary-color", "btn-secondary-background"],
  ["overline-foreground", "overline-background"],
];

const INTERNAL_MARKERS = ["revisão interna", 'class="tabs"', "Dials:"];

/** Fundo claro quente de papel (perto de #F4F1EA / #FBF8F3). */
export function isCream(hex: string): boolean {
  if (!/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex.trim())) return false;
  const c = parseColorToRgb(hex.trim().startsWith("#") ? hex.trim() : `#${hex.trim()}`);
  if (!c) return false;
  const { r, g, b } = c;
  return r >= 238 && b >= 205 && r - b >= 6 && r - g <= 14 && g >= b;
}

function stripBlocks(html: string, tags: string): string {
  return html.replace(new RegExp(`<(${tags})\\b[\\s\\S]*?</\\1>`, "gi"), " ");
}

export function visibleText(html: string): string[] {
  let t = stripBlocks(html, "style|script|title");
  t = t.replace(/<!--[\s\S]*?-->/g, " ");
  t = t.replace(/<[^>]+>/g, "\n");
  t = t.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
  return t
    .split("\n")
    .filter((x) => x.trim())
    .map((x) => x.replace(/\s+/g, " ").trim());
}

const collapse = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const normWords = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}_ ]/gu, "").trim();

/** Sinais tipográficos e de texto que denunciam página gerada (só avisos). */
export function aiSignals(html: string, store: DeliveryStore = {}): string[] {
  const avisos: string[] = [];
  const css = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const body = stripBlocks(html, "style|script");

  const highlighted: string[] = [];
  for (const m of body.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    if (/<(em|i|mark|strong|b)\b/i.test(m[2])) highlighted.push(collapse(m[2]));
  }
  if (highlighted.length) {
    avisos.push(
      `${highlighted.length} título(s) com palavra destacada em itálico/cor/peso: ${highlighted.slice(0, 4).join(" | ")}`,
    );
  }

  const titleFont = (store.fontes?.titulo ?? "").trim().toLowerCase();
  const textFont = (store.fontes?.texto ?? "").trim().toLowerCase();
  if (AI_FONTS.has(titleFont)) {
    avisos.push(
      `fonte de título "${store.fontes?.titulo}" está na lista de fontes da moda de IA (só se vier da marca, com justificativa)`,
    );
  }
  if (titleFont && titleFont === textFont && SOLO_FONTS.has(titleFont)) {
    avisos.push(`"${store.fontes?.titulo}" como única fonte`);
  }

  const declared = new Set<string>();
  for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/gi)) {
    for (const n of m[1].replace(/var\([^()]*\)/g, "").split(",")) {
      const name = n.trim().replace(/^['"]+|['"]+$/g, "").toLowerCase();
      if (name && !name.startsWith("var(")) declared.add(name);
    }
  }
  for (const n of [...declared].sort()) {
    if (AI_FONTS.has(n) && n !== titleFont && n !== textFont) {
      avisos.push(`fonte "${n}" da lista de fontes da moda de IA usada em algum bloco`);
    }
  }
  const loaded = new Set<string>();
  for (const m of html.matchAll(/family=([^:&"']+)/g)) loaded.add(m[1].replace(/\+|%20/g, " ").toLowerCase());
  for (const m of css.matchAll(/@font-face\s*{[^}]*font-family\s*:\s*([^;]+)/gi)) {
    loaded.add(m[1].replace(/^['"\s]+|['"\s]+$/g, "").toLowerCase());
  }
  const notLoaded = [...declared].filter((n) => !loaded.has(n) && !SYSTEM_FONTS.has(n) && !n.startsWith("--")).sort();
  if (notLoaded.length) {
    avisos.push(
      `fonte declarada e não carregada (no painel cai na fonte padrão; use var(--title-font-family) ou @import): ${notLoaded.join(", ")}`,
    );
  }

  const creams = new Set<string>();
  for (const [k, v] of Object.entries(store.tema ?? {})) {
    if (k.includes("background") && typeof v === "string" && isCream(v)) creams.add(v);
  }
  for (const m of css.matchAll(/background(?:-color)?\s*:\s*(#[0-9a-fA-F]{3,6})\b/g)) {
    if (isCream(m[1])) creams.add(m[1]);
  }
  if (creams.size) {
    avisos.push(
      `fundo creme de papel (${[...creams].slice(0, 4).join(", ")}): só se for da marca; com serifa de alto contraste é o visual padrão de IA`,
    );
  }

  if (store.prefixo) {
    const pref = new RegExp(`\\.${store.prefixo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-`);
    const labels = [...css.matchAll(/([^{}]+){([^{}]*)}/g)].filter(
      ([, sel, decl]) => pref.test(sel) && decl.includes("uppercase") && /letter-spacing\s*:\s*\.?[0-9.]+(em|px)/.test(decl),
    );
    if (labels.length >= 3) {
      avisos.push(
        `${labels.length} estilos com caixa alta espaçada nos blocos da loja (rótulo acima de cada título é acabamento de template)`,
      );
    }
  }

  const lines = visibleText(html);
  const all = lines.join("\n");
  const noFooter = visibleText(html.replace(/<footer\b[\s\S]*?<\/footer>/gi, " ")).join("\n");
  const dots = noFooter.split(" · ").length - 1;
  if (dots >= 6) avisos.push(`${dots} pontos médios ("A · B · C") no texto visível`);
  const arrows = (all.match(/[→←↗➜]/g) ?? []).length;
  if (arrows) avisos.push(`${arrows} seta(s) colada(s) no texto`);
  const phrases = [...new Set(AI_PHRASES.filter(([re]) => re.test(all)).map(([, label]) => label))].sort();
  if (phrases.length) avisos.push(`frases de IA: ${phrases.join(", ")}`);
  const questions = lines.filter((l) => /^[^?.!]{3,70}\?\s+\S/.test(l));
  if (questions.length) avisos.push(`pergunta retórica abrindo frase: ${questions.slice(0, 3).join(" | ")}`);

  const page = normWords(lines.join(" ")).replace(/\s+/g, " ");
  const seen = new Set<string>();
  for (const m of body.matchAll(/<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/gi)) {
    const t = normWords(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
    if (t.split(" ").length < 2 || seen.has(t)) continue;
    seen.add(t);
    const n = page.split(t).length - 1;
    if (n >= 3) avisos.push(`frase do título "${t}" aparece ${n} vezes na página (uma vez por página costuma bastar)`);
  }
  return avisos;
}

export function checkDelivery(html: string, store: DeliveryStore = {}, opts: DeliveryOptions = {}): CheckResult {
  const erros: string[] = [];
  const avisos: string[] = [];

  const placeholders = html.split("{{").length - 1;
  if (placeholders) erros.push(`${placeholders} placeholder(s) "{{" sem preencher`);

  if (opts.cliente) {
    const todos = html.split("TODO(content)").length - 1;
    if (todos) erros.push(`${todos} ocorrência(s) de TODO(content) visível na página do cliente`);
    for (const marker of INTERNAL_MARKERS) {
      if (html.includes(marker)) erros.push(`texto/UI interna vazada na página do cliente: "${marker}"`);
    }
  }

  const tema = store.tema ?? {};
  for (const [fg, bg] of THEME_PAIRS) {
    const f = tema[fg];
    const b = tema[bg];
    if (!f || !b || !parseColorToRgb(f) || !parseColorToRgb(b)) continue;
    const r = contrastRatio(f, b);
    if (r < MIN_CONTRAST) erros.push(`contraste insuficiente em ${fg} / ${bg}: ${r}:1 (< ${MIN_CONTRAST}:1)`);
  }

  for (const m of html.matchAll(/<header\b[^>]*>([\s\S]*?)<\/header>/gi)) {
    if (/<input\b/i.test(m[1])) {
      erros.push("header contém <input> aberto (proibido pelo Lime; use apenas botão-ícone)");
    }
  }

  for (const w of aiSignals(html, store)) avisos.push(`sinal de IA: ${w}`);
  return { erros, avisos };
}
