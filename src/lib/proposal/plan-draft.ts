/**
 * Rascunho do plano por ids. A IA e a tela de edição mandam o mesmo formato, só com ids
 * (voz:N, F1, R2, R2.1, C3, P4, pedidos.1); `resolvePlan` troca cada id pelo texto real
 * ou o recusa. Assim nenhuma evidência, cor ou autorização é inventada.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { ensureReadableForeground } from "@/lib/ai/architect";
import { normalizeHex } from "@/lib/ai/color-utils";
import type { StoreFact } from "@/lib/ai/identity-analyst";
import { sanitizeFontName } from "@/lib/irroba-blocks/sanitize";
import { storePrefix } from "@/lib/irroba-blocks/scoped-css";
import { has } from "./plan-check";
import { isAiFont } from "./rules/composition";
import type { Briefing, Identity, Plan, PlanBlock, PlanTheme, References, Voice } from "./schemas";

const str = (max: number) => z.string().transform((s) => s.trim().slice(0, max)).catch("");
const ref = str(40);

const ThemeDraftSchema = z.object({
  fundo: ref,
  texto: ref,
  primaria: ref,
  secundaria: ref,
  botao: ref,
  fonteTitulo: str(80),
  fonteTexto: str(80),
  motivoFonte: str(300),
});

const BlockDraftSchema = z.object({
  id: str(40),
  tipo: str(20),
  mecanismo: str(120),
  parecido_com: str(60),
  forma: str(200),
  duvida: str(300),
  /** F*, voz:N ou P* */
  evidencia: ref,
  /** R* ou R*.n */
  referencia: ref,
  titulo: str(200),
  /** voz:N, F* ou sem-titulo */
  origem_titulo: ref,
  so_desta_loja: str(300),
  /** Chave do briefing (pedidos.N, autorizaCondicoes, autorizaNavegacaoCategoria), nunca o texto. */
  pede_autorizacao: ref,
});
export type PlanBlockDraft = z.infer<typeof BlockDraftSchema>;

const MAX_BLOCKS = 12;

/** Tolerante: campo inválido vira vazio e a trava acusa o que faltou. */
export const PlanDraftSchema = z.object({
  ideia_central: str(400),
  evidencia_ideia: z
    .array(z.unknown())
    .catch([])
    .transform((a) => a.flatMap((x) => (typeof x === "string" || typeof x === "number" ? [String(x).trim().slice(0, 40)] : [])).slice(0, 6)),
  o_que_do_esqueleto: str(400),
  autorizado_mais_blocos: ref,
  tema: ThemeDraftSchema.catch(() => ThemeDraftSchema.parse({})),
  blocos: z
    .array(z.unknown())
    .catch([])
    .transform((a) =>
      a.slice(0, MAX_BLOCKS).flatMap((b) => {
        const r = BlockDraftSchema.safeParse(b);
        return r.success ? [r.data] : [];
      }),
    ),
});
export type PlanDraft = z.infer<typeof PlanDraftSchema>;

export const emptyPlanDraft = (): PlanDraft => PlanDraftSchema.parse({});
export const emptyBlockDraft = (): PlanBlockDraft => BlockDraftSchema.parse({});

export interface PlanOption {
  id: string;
  texto: string;
  detalhe?: string;
}

/** Tudo que o plano pode apontar, com o id que a IA e a tela usam. */
export interface PlanIds {
  voz: PlanOption[];
  fatos: PlanOption[];
  /** R* (site), R*.n (mecanismo) e R*.v* (ideia de visual, só para o prompt). */
  referencias: Array<PlanOption & { grupo: "site" | "mecanismo" | "ideia" }>;
  cores: PlanOption[];
  fotos: PlanOption[];
  /** Pedidos do cliente escritos no briefing: a única fonte de `autorizado`. */
  pedidos: PlanOption[];
}

export interface PlanSource {
  briefing: Briefing | null;
  identity: Identity | null;
  voice: Voice | null;
  references: References | null;
}

const AUTH_KEYS: ReadonlyArray<[key: "autorizaCondicoes" | "autorizaNavegacaoCategoria", label: string]> = [
  ["autorizaCondicoes", "faixa de condições"],
  ["autorizaNavegacaoCategoria", "navegação por categoria"],
];

/** Cores medidas na loja, sem repetição, na ordem fundos, textos, botões, artes. */
function measuredColors(identity: Identity | null): PlanOption[] {
  if (!identity) return [];
  const { fundos, textos, botoes, artes } = identity.paleta;
  const all: Array<[string, string]> = [
    ...fundos.map((h): [string, string] => [h, "fundo"]),
    ...textos.map((h): [string, string] => [h, "texto"]),
    ...botoes.map((h): [string, string] => [h, "botão"]),
    ...artes.map((a): [string, string] => [a.hex, "arte"]),
  ];
  const seen = new Set<string>();
  const out: PlanOption[] = [];
  for (const [raw, where] of all) {
    const hex = normalizeHex(raw, "").toUpperCase();
    if (!hex || seen.has(hex)) continue;
    seen.add(hex);
    out.push({ id: `C${out.length + 1}`, texto: hex, detalhe: where });
  }
  return out;
}

export function planIds(wf: PlanSource, facts: ReadonlyArray<StoreFact>): PlanIds {
  const referencias: PlanIds["referencias"] = [];
  (wf.references?.referencias ?? []).forEach((r, i) => {
    const site = `R${i + 1}`;
    referencias.push({ id: site, texto: r.nome || r.url || site, detalhe: r.url, grupo: "site" });
    r.mecanismos.forEach((m, j) => referencias.push({ id: `${site}.${j + 1}`, texto: m, detalhe: r.nome, grupo: "mecanismo" }));
    r.ideias.forEach((idea, j) => referencias.push({ id: `${site}.v${j + 1}`, texto: idea, detalhe: r.nome, grupo: "ideia" }));
  });
  const pedidos: PlanOption[] = [];
  (wf.briefing?.pedidos ?? []).forEach((p, i) => {
    if (has(p)) pedidos.push({ id: `pedidos.${i + 1}`, texto: p.trim() });
  });
  for (const [key, label] of AUTH_KEYS) {
    const t = wf.briefing?.[key];
    if (t && has(t)) pedidos.push({ id: key, texto: t.trim(), detalhe: label });
  }
  return {
    voz: (wf.voice?.frases ?? [])
      .filter((f) => has(f.frase) && has(f.fonte))
      .map((f) => ({ id: `voz:${f.id}`, texto: f.frase!, detalhe: f.fonte })),
    fatos: facts.map((f, i) => ({ id: `F${i + 1}`, texto: f.texto, detalhe: f.fonte })),
    referencias,
    cores: measuredColors(wf.identity),
    fotos: (wf.identity?.fotos ?? []).map((f, i) => ({ id: `P${i + 1}`, texto: f.url, detalhe: f.classe ? `classe ${f.classe}` : "sem classe" })),
    pedidos,
  };
}

export interface PlanResolveContext {
  ids: PlanIds;
  loja: string;
  prefix: string;
  /** Referência escolhida para o esqueleto na etapa anterior: o plano não escolhe outra. */
  esqueleto?: string;
  /** Fontes medidas na loja: só elas liberam uma fonte "de IA". */
  fontes: string[];
}

export function resolveContext(wf: PlanSource & { storeName: string; facts: ReadonlyArray<StoreFact> }): PlanResolveContext {
  return {
    ids: planIds(wf, wf.facts),
    loja: wf.storeName,
    prefix: storePrefix(wf.storeName || "loja"),
    esqueleto: wf.references?.escolha?.esqueleto,
    fontes: wf.identity?.fontes ?? [],
  };
}

const find = (list: ReadonlyArray<PlanOption>, id: string) => list.find((o) => o.id === id);
const compact = (s: string) => s.replace(/\s+/g, "");

/** Id de fato ou foto em maiúscula (f2 vira F2); voz como veio. */
function normalizeId(raw: string): string {
  const s = compact(raw);
  return /^[fpc]\d+$/i.test(s) ? s.toUpperCase() : s.replace(/^voz:/i, "voz:");
}

/** Evidência da loja: fato, frase da voz ou foto. O texto guarda o id na frente para a tela voltar ao rascunho. */
function evidenceText(ids: PlanIds, raw: string): string | undefined {
  const id = normalizeId(raw);
  const fact = find(ids.fatos, id);
  if (fact) return `${fact.id}: ${fact.texto} (${fact.detalhe})`;
  const phrase = find(ids.voz, id);
  if (phrase) return `${phrase.id} "${phrase.texto}" (${phrase.detalhe})`;
  const photo = find(ids.fotos, id);
  if (photo) return `${photo.id}: foto ${photo.texto}`;
  return undefined;
}

const LEADING_ID = /^(voz:[^\s"]+|F\d+|P\d+)/;

function blockId(raw: string, i: number, used: Set<string>): string {
  const want =
    raw
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 30) || `b${i + 1}`;
  // Laço até achar um id livre: ['a', 'a-3', 'a'] não pode dar 'a-3' duas vezes
  let id = want;
  for (let n = i + 1; used.has(id); n++) id = `${want}-${n}`;
  used.add(id);
  return id;
}

export interface ResolvedPlan {
  plan: Plan;
  /** Ids que não existem (ou cor fora da paleta, fonte reprovada), com o campo. */
  recusados: string[];
}

export function resolvePlan(draft: PlanDraft, ctx: PlanResolveContext): ResolvedPlan {
  const { ids } = ctx;
  const recusados: string[] = [];
  const refuse = (value: string, campo: string) => {
    if (value) recusados.push(`${value} (${campo})`);
    return undefined;
  };
  const authorization = (key: string, campo: string) => {
    if (!key) return undefined;
    return find(ids.pedidos, compact(key))?.texto ?? refuse(key, campo);
  };

  const color = (raw: string, campo: string): string | undefined => {
    if (!raw) return undefined;
    const byId = find(ids.cores, normalizeId(raw));
    if (byId) return byId.texto;
    const hex = normalizeHex(raw, "").toUpperCase();
    return ids.cores.find((c) => hex && c.texto === hex)?.texto ?? refuse(raw, `${campo}: cor fora da paleta medida`);
  };
  const measuredFonts = new Set(ctx.fontes.map((f) => f.trim().toLowerCase()));
  const font = (raw: string, campo: string): string | undefined => {
    const name = sanitizeFontName(raw, "");
    if (!name) return undefined;
    if (isAiFont(name) && !measuredFonts.has(name.toLowerCase())) return refuse(name, `${campo}: fonte de IA que a loja não usa`);
    return name;
  };

  const t = draft.tema;
  const fundo = color(t.fundo, "fundo do tema");
  const textoMedido = color(t.texto, "texto do tema");
  const tema: PlanTheme = {
    fundo,
    // O texto sobre o fundo é calculado para ter contraste; a cor medida fica se já passa
    texto: fundo ? ensureReadableForeground(fundo, textoMedido).toUpperCase() : textoMedido,
    primaria: color(t.primaria, "cor primária"),
    secundaria: color(t.secundaria, "cor secundária"),
    botao: color(t.botao, "cor do botão"),
    fonteTitulo: font(t.fonteTitulo, "fonte do título"),
    fonteTexto: font(t.fonteTexto, "fonte do texto"),
    motivoFonte: t.motivoFonte || undefined,
  };
  const hasTheme = Object.values(tema).some(Boolean);

  const evidencia_ideia = [
    ...new Set(draft.evidencia_ideia.map((e) => evidenceText(ids, e) ?? refuse(e, "evidência da ideia central")).filter((e) => e !== undefined)),
  ];

  const used = new Set<string>();
  const blocos = draft.blocos.map((b, i): PlanBlock => {
    const id = blockId(b.id, i, used);
    const tipo = b.tipo.toLowerCase() || undefined;
    const where = `bloco ${id}`;

    let origem: string | undefined;
    let titulo = b.titulo || undefined;
    const o = b.origem_titulo.trim();
    if (/^sem-?t[ií]tulo$/i.test(o)) origem = "sem-titulo";
    else if (o) {
      const nid = normalizeId(o.replace(/^fato:/i, ""));
      const phrase = find(ids.voz, nid);
      const fact = find(ids.fatos, nid);
      if (phrase) {
        origem = phrase.id;
        titulo ??= phrase.texto;
      } else if (fact) origem = `fato:${fact.id} (${fact.detalhe})`;
      else refuse(o, `origem do título do ${where}`);
    }

    let referencia: string | undefined;
    if (b.referencia) {
      const r = ids.referencias.find((x) => x.id === compact(b.referencia).toUpperCase().replace(/V/g, "v") && x.grupo !== "ideia");
      referencia = r?.id ?? refuse(b.referencia, `referência do ${where}`);
    }

    return {
      id,
      tipo,
      arquivo: tipo === "html" ? `${ctx.prefix}-${id}.html` : undefined,
      mecanismo: b.mecanismo || undefined,
      parecido_com: b.parecido_com || undefined,
      forma: b.forma || undefined,
      duvida: b.duvida || undefined,
      evidencia: b.evidencia ? (evidenceText(ids, b.evidencia) ?? refuse(b.evidencia, `evidência do ${where}`)) : undefined,
      referencia,
      titulo,
      origem_titulo: origem,
      so_desta_loja: b.so_desta_loja || undefined,
      autorizado: authorization(b.pede_autorizacao, `autorização do ${where}`),
    };
  });

  const plan: Plan = {
    loja: ctx.loja,
    ideia_central: draft.ideia_central || undefined,
    evidencia_ideia,
    esqueleto_de: ctx.esqueleto,
    o_que_do_esqueleto: draft.o_que_do_esqueleto || undefined,
    autorizado_mais_blocos: authorization(draft.autorizado_mais_blocos, "autorização para mais blocos HTML"),
    blocos,
    ...(hasTheme ? { tema } : {}),
  };
  return { plan, recusados };
}

/** Volta do plano gravado para o rascunho que a tela edita. */
export function draftFromPlan(plan: Plan, ids: PlanIds): PlanDraft {
  const idOf = (text: string | undefined) => LEADING_ID.exec(text ?? "")?.[1] ?? "";
  const keyOf = (text: string | undefined) => (text ? (ids.pedidos.find((p) => p.texto === text.trim())?.id ?? "") : "");
  const colorId = (hex: string | undefined) => (hex ? (ids.cores.find((c) => c.texto === hex.toUpperCase())?.id ?? "") : "");
  const origin = (o: string | undefined) => {
    if (!o) return "";
    if (o === "sem-titulo" || o.startsWith("voz:")) return o;
    return /^fato:(F\d+)/.exec(o)?.[1] ?? "";
  };
  return PlanDraftSchema.parse({
    ideia_central: plan.ideia_central ?? "",
    evidencia_ideia: plan.evidencia_ideia.map(idOf).filter(Boolean),
    o_que_do_esqueleto: plan.o_que_do_esqueleto ?? "",
    autorizado_mais_blocos: keyOf(plan.autorizado_mais_blocos),
    tema: {
      fundo: colorId(plan.tema?.fundo),
      texto: colorId(plan.tema?.texto),
      primaria: colorId(plan.tema?.primaria),
      secundaria: colorId(plan.tema?.secundaria),
      botao: colorId(plan.tema?.botao),
      fonteTitulo: plan.tema?.fonteTitulo ?? "",
      fonteTexto: plan.tema?.fonteTexto ?? "",
      motivoFonte: plan.tema?.motivoFonte ?? "",
    },
    blocos: plan.blocos.map((b) => ({
      id: b.id ?? "",
      tipo: b.tipo ?? "",
      mecanismo: b.mecanismo ?? "",
      parecido_com: b.parecido_com ?? "",
      forma: b.forma ?? "",
      duvida: b.duvida ?? "",
      evidencia: idOf(b.evidencia),
      referencia: b.referencia ?? "",
      titulo: b.titulo ?? "",
      origem_titulo: origin(b.origem_titulo),
      so_desta_loja: b.so_desta_loja ?? "",
      pede_autorizacao: keyOf(b.autorizado),
    })),
  });
}

/** Impressão digital da ideia, do tema e dos blocos: aberturas e home sabem se o plano mudou. */
export function planHash(plan: Plan): string {
  const body = JSON.stringify({ ideia: plan.ideia_central ?? "", tema: plan.tema ?? null, blocos: plan.blocos });
  return createHash("sha256").update(body).digest("hex");
}
