/**
 * Três aberturas (passo 4 da skill-lime). A IA devolve as três de uma vez; aqui elas são
 * conferidas: HTML sanitizado com o prefixo da loja, só imagens da própria loja, foto do
 * banner apontada por id (P*), origem do título e referência que existem.
 */
import * as cheerio from "cheerio";
import { z } from "zod";
import { ensureReadableForeground } from "@/lib/ai/architect";
import { parseColorToRgb } from "@/lib/ai/color-utils";
import type { StoreFact } from "@/lib/ai/identity-analyst";
import { sanitizeCustomHtmlBlock, validateCustomHtmlBlock } from "@/lib/irroba-blocks/sanitize";
import { isValidBlueprintImageUrl, type StoreBlueprint } from "@/lib/types/blueprint";
import { has, type CheckResult } from "./plan-check";
import { planHash, resolveContext, type PlanIds, type PlanSource } from "./plan-draft";
import { OPENING_AXES, OPENING_IDS, type Identity, type Opening, type Plan, type PlanTheme } from "./schemas";
import { sequenceRatio } from "./sequence-match";
import type { WorkflowData } from "./stages";

/** Cada HTML é cortado aqui antes de qualquer análise. */
export const MAX_OPENING_HTML = 40_000;
/** Composições com mais que isto de igualdade são a mesma abertura com outra cor. */
const COMPOSITION_SIMILAR = 0.6;

const str = (max: number) => z.string().transform((s) => s.trim().slice(0, max)).catch("");

const OptionDraftSchema = z.object({
  referencia: str(40),
  eixo: str(20),
  composicao: str(300),
  titulo: str(200),
  origem_titulo: str(40),
  html: z.string().transform((s) => s.slice(0, MAX_OPENING_HTML)).catch(""),
  banner: z.object({ foto: str(10), titulo: str(200), cta: str(60) }).catch({ foto: "", titulo: "", cta: "" }),
});

/** Tolerante: opção inválida some, campo inválido vira vazio e a trava acusa. */
export const OpeningsDraftSchema = z.object({
  opcoes: z
    .array(z.unknown())
    .catch([])
    .transform((a) =>
      a.slice(0, OPENING_IDS.length).flatMap((o) => {
        const r = OptionDraftSchema.safeParse(o);
        return r.success ? [r.data] : [];
      }),
    ),
});
export type OpeningsDraft = z.infer<typeof OpeningsDraftSchema>;

export type OpeningType = Opening["tipo"];

export interface OpeningsContext {
  tipo: OpeningType;
  prefix: string;
  ids: PlanIds;
  /** Fotos da identidade, na ordem dos ids P*. */
  fotos: Identity["fotos"];
  /** Endereços de imagem aceitos no HTML: fotos, produtos e logo da loja. */
  images: ReadonlySet<string>;
}

/** Tipo da abertura: o primeiro bloco do plano decide. */
export function openingType(plan: Plan | null): OpeningType | null {
  const tipo = plan?.blocos[0]?.tipo;
  return tipo === "html" || tipo === "banner" ? tipo : null;
}

export function openingImages(identity: Identity | null, productImages: ReadonlyArray<string>): Set<string> {
  const all = [...(identity?.fotos ?? []).map((f) => f.url), identity?.logo ?? "", ...productImages];
  return new Set(all.map((u) => u.trim()).filter((u) => /^https?:\/\//i.test(u)));
}

export function openingsContext(
  wf: PlanSource & { storeName: string; facts: ReadonlyArray<StoreFact>; plan: Plan | null },
  productImages: ReadonlyArray<string>,
): OpeningsContext | null {
  const tipo = openingType(wf.plan);
  if (!tipo) return null;
  const { ids, prefix } = resolveContext(wf);
  return { tipo, prefix, ids, fotos: wf.identity?.fotos ?? [], images: openingImages(wf.identity, productImages) };
}

const FONT_HOSTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//i;
/**
 * Um token de CSS por vez, da esquerda para a direita: `url(...)` (com aspas, que podem ter
 * ")" dentro), string entre aspas (image-set("…"), @import "…") ou endereço solto.
 */
const CSS_TOKEN = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)|"([^"]*)"|'([^']*)'|(\bhttps?:\/\/[^\s"'()<>,;\\]+)/gi;
/** Endereço absoluto: http(s) ou sem protocolo (//host). */
const ABSOLUTE = /^(?:https?:)?\/\//i;
const HAS_ABSOLUTE = /^\s*\/\/[a-z0-9]|https?:\/\//i;
/** Atributos que carregam recurso; `href` de `<a>`/`<area>` é navegação e fica. */
const RESOURCE_ATTRS = ["src", "srcset", "imagesrcset", "href", "xlink:href", "poster", "background", "data", "action", "lowsrc", "dynsrc", "longdesc", "ping", "manifest", "codebase"];
const LINK_TAGS = new Set(["a", "area"]);

/**
 * Imagens e endereços de fora da loja saem: `<img>` com endereço desconhecido some, `url()`
 * do CSS vira `none`, string com endereço absoluto fica vazia e atributo de recurso com
 * endereço de fora (background=, poster=…) é removido. Só passam as imagens da loja e as
 * fontes do Google (fonts.googleapis.com e fonts.gstatic.com).
 */
export function keepStoreImages(html: string, allowed: ReadonlySet<string>): { html: string; removidas: number } {
  let removidas = 0;
  const ok = (u: string | undefined) => Boolean(u && allowed.has(u.trim()));
  const okOrFont = (u: string) => ok(u) || FONT_HOSTS.test(u.trim());
  const fixCss = (css: string) =>
    css.replace(CSS_TOKEN, (all, u1?: string, u2?: string, u3?: string, s1?: string, s2?: string, bare?: string) => {
      const url = u1 ?? u2 ?? u3;
      if (url !== undefined) {
        if (okOrFont(url)) return all;
        removidas++;
        return "none";
      }
      const str = s1 ?? s2;
      if (str !== undefined) {
        if (!HAS_ABSOLUTE.test(str) || okOrFont(str)) return all;
        removidas++;
        return s1 !== undefined ? '""' : "''";
      }
      if (bare && !okOrFont(bare)) {
        removidas++;
        return "";
      }
      return all;
    });
  const withCss = html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (_, open: string, css: string, close: string) => `${open}${fixCss(css)}${close}`);
  const $ = cheerio.load(`<div id="__irb_img_root__">${withCss}</div>`);
  const root = $("#__irb_img_root__");
  const candidates = (v: string) => v.split(",").map((c) => c.trim().split(/\s+/)[0]).filter(Boolean);
  root.find("img, image, video, source").each((_, el) => {
    const node = $(el);
    const urls = [
      node.attr("src"),
      node.attr("href"),
      node.attr("xlink:href"),
      node.attr("poster"),
      ...candidates(node.attr("srcset") ?? ""),
    ].filter((u): u is string => Boolean(u && u.trim()));
    if (!urls.length || urls.some((u) => !ok(u))) {
      node.remove();
      removidas++;
    }
  });
  root.find("*").each((_, el) => {
    const node = $(el);
    const attribs = (el as unknown as { attribs?: Record<string, string>; tagName?: string }).attribs ?? {};
    const tag = ((el as unknown as { tagName?: string }).tagName ?? "").toLowerCase();
    for (const name of Object.keys(attribs)) {
      const lower = name.toLowerCase();
      if (lower === "style") {
        node.attr(name, fixCss(attribs[name] ?? ""));
        continue;
      }
      if (!RESOURCE_ATTRS.includes(lower) || (lower === "href" && LINK_TAGS.has(tag))) continue;
      const value = attribs[name] ?? "";
      const urls = lower.endsWith("srcset") ? candidates(value) : [value.trim()];
      if (urls.some((u) => ABSOLUTE.test(u) && !ok(u))) {
        node.removeAttr(name);
        removidas++;
      }
    }
  });
  return { html: root.html() ?? "", removidas };
}

const compact = (s: string) => s.replace(/\s+/g, "");

/** voz:N, F* ou sem-titulo, no mesmo formato do plano. */
function resolveOrigin(ids: PlanIds, raw: string): { origem?: string; frase?: string } {
  const o = raw.trim();
  if (/^sem-?t[ií]tulo$/i.test(o)) return { origem: "sem-titulo" };
  const id = compact(o.replace(/^fato:/i, ""));
  const nid = /^f\d+$/i.test(id) ? id.toUpperCase() : id.replace(/^voz:/i, "voz:");
  const phrase = ids.voz.find((v) => v.id === nid);
  if (phrase) return { origem: phrase.id, frase: phrase.texto };
  const fact = ids.fatos.find((f) => f.id === nid);
  if (fact) return { origem: `fato:${fact.id} (${fact.detalhe})` };
  return {};
}

export interface ParsedOpenings {
  opcoes: Opening[];
  /** Ids que não existem, com o campo. */
  recusados: string[];
}

/** Resposta da IA (já em objeto) em aberturas conferidas. */
export function parseOpenings(raw: unknown, ctx: OpeningsContext): ParsedOpenings {
  const draft = OpeningsDraftSchema.safeParse(raw);
  const recusados: string[] = [];
  const opcoes = (draft.success ? draft.data.opcoes : []).map((d, i): Opening => {
    const id = OPENING_IDS[i];
    const avisos: string[] = [];
    const where = `abertura ${id}`;

    let referencia: string | undefined;
    if (d.referencia) {
      const want = compact(d.referencia).toUpperCase().replace(/V/g, "v");
      referencia = ctx.ids.referencias.find((r) => r.id === want)?.id;
      if (!referencia) recusados.push(`${d.referencia} (referência da ${where})`);
    }

    const { origem, frase } = d.origem_titulo ? resolveOrigin(ctx.ids, d.origem_titulo) : {};
    if (d.origem_titulo && !origem) recusados.push(`${d.origem_titulo} (origem do título da ${where})`);
    const titulo = d.titulo || d.banner.titulo || frase || undefined;
    const eixo = (OPENING_AXES as readonly string[]).includes(d.eixo) ? (d.eixo as Opening["eixo"]) : "composicao";
    const base: Opening = {
      id,
      tipo: ctx.tipo,
      referencia,
      eixo,
      composicao: d.composicao || undefined,
      titulo,
      origem_titulo: origem,
      prefix: ctx.prefix,
      capturas: [],
      avisos,
    };

    if (ctx.tipo === "banner") {
      const fotoId = compact(d.banner.foto).toUpperCase();
      const i = /^P(\d+)$/.exec(fotoId) ? Number(fotoId.slice(1)) - 1 : -1;
      const foto = ctx.fotos[i];
      if (!foto) {
        if (d.banner.foto) recusados.push(`${d.banner.foto} (foto da ${where})`);
        return base;
      }
      const url = foto.url.trim();
      // data:, endereço longo ou relativo quebrariam o blueprint da home: a trava pede outra foto
      if (!/^https?:\/\//i.test(url) || !isValidBlueprintImageUrl(url)) {
        avisos.push(`A foto ${fotoId} não tem endereço de imagem aceito (http/https); escolha outra P*`);
        return base;
      }
      if (foto.classe !== "A") avisos.push(`A foto ${fotoId} não é classe A (campanha ou estúdio)`);
      return { ...base, banner: { foto: fotoId, url, titulo: titulo ?? "", cta: d.banner.cta } };
    }

    if (!d.html.trim()) return base;
    const { html: kept, removidas } = keepStoreImages(d.html, ctx.images);
    if (removidas) avisos.push(`${removidas} imagem(ns) de fora da loja removida(s)`);
    avisos.push(...validateCustomHtmlBlock(kept, { prefix: ctx.prefix }));
    const html = sanitizeCustomHtmlBlock(kept, { prefix: ctx.prefix });
    return { ...base, html: html || undefined };
  });
  return { opcoes, recusados };
}

const siteOf = (ref: string | undefined) => /^R\d+/.exec(ref ?? "")?.[0];

/** O que a IA pode resolver refazendo as aberturas (não inclui a escolha nem o plano). */
export function checkOpeningOptions(opcoes: ReadonlyArray<Opening>): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  if (opcoes.length < OPENING_IDS.length) out.erros.push(`faltam aberturas: ${opcoes.length} de ${OPENING_IDS.length}`);
  for (const o of opcoes) {
    const where = `abertura ${o.id}`;
    if (o.tipo === "html" && !has(o.html)) out.erros.push(`${where} sem HTML válido`);
    if (o.tipo === "banner" && !o.banner) out.erros.push(`${where} sem foto da loja (P*)`);
    if (o.tipo === "banner" && o.banner && !has(o.banner.cta)) out.erros.push(`${where} sem texto do botão`);
    if (!o.referencia) out.erros.push(`${where} sem referência (R*)`);
    if (!o.origem_titulo) out.erros.push(`${where}: título sem origem (voz:N, F* ou sem-titulo)`);
    else if (o.origem_titulo !== "sem-titulo" && !has(o.titulo)) out.erros.push(`${where}: título vazio`);
    if (!has(o.composicao)) out.erros.push(`${where}: descreva a composição`);
  }
  for (let i = 0; i < opcoes.length; i++) {
    for (let j = i + 1; j < opcoes.length; j++) {
      const [a, b] = [opcoes[i], opcoes[j]];
      const site = siteOf(a.referencia);
      if (site && site === siteOf(b.referencia)) {
        out.erros.push(`aberturas ${a.id} e ${b.id} saem da mesma referência (${site}); cada uma vem de uma referência diferente`);
      }
      if (has(a.composicao) && has(b.composicao)) {
        const ratio = sequenceRatio(a.composicao!.toLowerCase(), b.composicao!.toLowerCase());
        if (ratio > COMPOSITION_SIMILAR) {
          out.erros.push(`aberturas ${a.id} e ${b.id} têm composição ${Math.round(ratio * 100)}% igual; mude a composição, não só a cor`);
        }
      }
    }
  }
  if (opcoes.length === OPENING_IDS.length && new Set(opcoes.map((o) => o.eixo)).size === 1) {
    out.avisos.push(`as três aberturas mudam só em ${opcoes[0].eixo}; varie também a foto ou a tipografia`);
  }
  return out;
}

/** Trava da etapa: aberturas do plano atual, conferidas, com uma escolhida. */
export function checkOpeningsStage(data: Pick<WorkflowData, "plan" | "openings">): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  const { plan, openings } = data;
  if (!plan) {
    out.erros.push("Aprove o plano antes das aberturas");
    return out;
  }
  if (!openingType(plan)) out.erros.push("o primeiro bloco do plano precisa ser a abertura: tipo html ou banner");
  if (!openings?.opcoes.length) {
    out.erros.push("Gere as três aberturas");
    return out;
  }
  if (openings.planHash !== planHash(plan)) out.erros.push("o plano mudou depois das aberturas; gere de novo");
  const options = checkOpeningOptions(openings.opcoes);
  out.erros.push(...options.erros);
  out.avisos.push(...options.avisos);
  if (!openings.escolhida || !openings.opcoes.some((o) => o.id === openings.escolhida)) out.erros.push("Escolha uma das três aberturas");
  const semCaptura = openings.opcoes.filter((o) => o.capturas.length === 0).map((o) => o.id);
  if (semCaptura.length) out.avisos.push(`Sem captura: abertura ${semCaptura.join(", ")}`);
  return out;
}

/**
 * O tema do plano por cima do blueprint e todo par texto/fundo do tema com contraste de leitura.
 * Uma só função para a prévia das aberturas e para a home: as duas mostram as mesmas cores.
 */
export function withPlanTheme(bp: StoreBlueprint, tema: PlanTheme | undefined): StoreBlueprint {
  const theme = { ...bp.theme };
  if (tema?.fundo) {
    theme.bodyBackground = tema.fundo;
    theme.bodyForeground = ensureReadableForeground(tema.fundo, tema.texto ?? theme.bodyForeground);
  }
  if (tema?.primaria) theme.primaryBackground = tema.primaria;
  if (tema?.secundaria) theme.secondaryBackground = tema.secundaria;
  if (tema?.botao) theme.btnPrimaryBackground = tema.botao;
  if (tema?.fonteTitulo) theme.headingFont = tema.fonteTitulo;
  if (tema?.fonteTexto) theme.bodyFont = tema.fonteTexto;
  const fix = (bg: string, fg: string) => (parseColorToRgb(bg) ? ensureReadableForeground(bg, fg) : fg);
  theme.bodyForeground = fix(theme.bodyBackground, theme.bodyForeground);
  theme.primaryForeground = fix(theme.primaryBackground, theme.primaryForeground);
  theme.secondaryForeground = fix(theme.secondaryBackground, theme.secondaryForeground);
  theme.neutralForeground = fix(theme.neutralBackground, theme.neutralForeground);
  theme.btnPrimaryColor = fix(theme.btnPrimaryBackground, theme.btnPrimaryColor);
  theme.btnSecondaryColor = fix(theme.btnSecondaryBackground, theme.btnSecondaryColor);
  return { ...bp, theme };
}
