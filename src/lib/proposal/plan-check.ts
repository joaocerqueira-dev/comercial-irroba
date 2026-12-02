/**
 * Trava do plano (port fiel de skill-lime/scripts/checar_plano.py). Roda ANTES de construir:
 * se devolver erros, o plano é refeito; nunca se renomeia mecanismo ou forma para passar,
 * e `autorizado` só aceita uma frase real do usuário.
 */
import { isMechanism, MECHANISM_IDS, NEEDS_USER_REQUEST, PLAN_BLOCK_TYPES } from "./mechanisms";
import type { HistoryEntry, Plan, PlanBlock, References, Voice } from "./schemas";
import { sequenceRatio } from "./sequence-match";

export const HISTORY_WINDOW = 6; // últimos projetos olhados para saturação
export const SATURATED = 3; // em 3 dos 6, o mecanismo só volta com autorização
export const SIMILAR = 0.62; // medido em 25/11: pares que o usuário achou parecidos ficaram em 0,63+
export const MAX_HTML = 3;
export const MIN_VOICE_PHRASES = 30;
export const MIN_CANDIDATES = 8;
export const MIN_FULL_REFERENCES = 4;
export const MIN_REFERENCE_BLOCKS = 5;
const FORM_SIMILAR = 0.6;

export interface CheckResult {
  erros: string[];
  avisos: string[];
}

const EMPTY = /^\s*(|-|n\/a|todo|xxx?|\.+)\s*$/i;

export function has(v: unknown): boolean {
  return v !== undefined && v !== null && v !== "" && !EMPTY.test(String(v));
}

/** Frases válidas da voz, por id. */
export function checkVoice(voice: Voice | null | undefined, out: CheckResult): Map<string, string> {
  const good = (voice?.frases ?? []).filter((f) => has(f.frase) && has(f.fonte));
  if (good.length < MIN_VOICE_PHRASES) {
    out.erros.push(`voz tem ${good.length} frase(s) reais com fonte; o mínimo é ${MIN_VOICE_PHRASES}`);
  }
  if (new Set(good.map((f) => f.frase!.trim().toLowerCase())).size < good.length) {
    out.erros.push("voz tem frase repetida");
  }
  return new Map(good.map((f) => [String(f.id), f.frase!]));
}

/** Ids válidos de referência (R1, R1.2…) para o plano apontar. */
export function checkReferences(refs: References | null | undefined, out: CheckResult): Set<string> {
  const list = refs?.referencias ?? [];
  const ids = new Set<string>();
  // Links dados pelo usuário mandam: os mínimos da busca viram aviso, e basta uma referência completa.
  const informed = list.some((r) => r.origem === "informada");
  const minimum = informed ? out.avisos : out.erros;
  const candidates = refs?.candidatas?.length ?? 0;
  if (candidates < MIN_CANDIDATES && !informed) {
    out.erros.push(`referências: ${candidates} candidata(s); pesquise ao menos ${MIN_CANDIDATES} e liste em "candidatas"`);
  }
  let complete = 0;
  list.forEach((r, idx) => {
    const i = idx + 1;
    ids.add(`R${i}`);
    r.mecanismos.forEach((_, j) => ids.add(`R${i}.${j + 1}`));
    if (r.pagina_inteira && r.capturas.length > 0 && r.blocos.length >= MIN_REFERENCE_BLOCKS) complete++;
    if (!has(r.achada_em)) {
      out.erros.push(`R${i}: diga em "achada_em" a busca ou página onde achou (memória não conta)`);
    }
  });
  if (informed && complete < 1) out.erros.push("nenhuma referência com página inteira capturada e blocos anotados");
  if (complete < MIN_FULL_REFERENCES) {
    minimum.push(
      `${complete} referência(s) com página inteira capturada e ${MIN_REFERENCE_BLOCKS} ou mais blocos anotados; o mínimo é ${MIN_FULL_REFERENCES}`,
    );
  }
  if (!list.some((r) => r.tipo === "fora do segmento" && !r.erro)) {
    minimum.push("nenhuma referência de fora do segmento");
  }
  return ids;
}

/** Sequência da home sem newsletter; listas vizinhas contam uma vez. */
export function homeOrder(blocks: ReadonlyArray<{ mecanismo: string }>): string[] {
  const s: string[] = [];
  for (const b of blocks) {
    const m = b.mecanismo;
    if (m === "newsletter" || (s.length && m === "lista" && s[s.length - 1] === "lista")) continue;
    s.push(m === "beneficios" ? "condicoes" : m);
  }
  return s;
}

/** Mecanismo efetivo de um bloco HTML (o `parecido_com` quando é "novo:"). */
function baseMechanism(b: PlanBlock): string {
  const m = b.mecanismo ?? "";
  return m.startsWith("novo:") ? (b.parecido_com ?? "") : m;
}

/** Como um plano entra no histórico: blocos HTML pelo mecanismo, os demais pelo tipo. */
export function planToHistoryBlocks(plan: Plan): HistoryEntry["blocos"] {
  return plan.blocos.flatMap((b) => {
    if (b.tipo === "html") {
      const base = baseMechanism(b);
      return isMechanism(base) ? [{ mecanismo: base, forma: b.forma }] : [];
    }
    return b.tipo ? [{ mecanismo: b.tipo }] : [];
  });
}

export interface HistoryUsage {
  /** Os últimos HISTORY_WINDOW projetos, do mais antigo ao mais novo. */
  recent: HistoryEntry[];
  /** Em quantos dos projetos recentes cada mecanismo apareceu. */
  usage: Map<string, number>;
  /** Formas já usadas por mecanismo, com o projeto (histórico inteiro). */
  forms: Map<string, Array<[forma: string, projeto: string]>>;
}

/** Contagem do histórico: a mesma para o prompt do plano e para a trava. */
export function historyUsage(history: ReadonlyArray<HistoryEntry>): HistoryUsage {
  const recent = [...history].sort((a, b) => a.data.localeCompare(b.data)).slice(-HISTORY_WINDOW);
  const usage = new Map<string, number>();
  for (const r of recent) {
    for (const m of new Set(r.blocos.map((b) => b.mecanismo))) usage.set(m, (usage.get(m) ?? 0) + 1);
  }
  const forms = new Map<string, Array<[string, string]>>();
  for (const r of history) {
    for (const b of r.blocos) {
      if (!b.forma) continue;
      const list = forms.get(b.mecanismo) ?? [];
      list.push([b.forma, r.projeto]);
      forms.set(b.mecanismo, list);
    }
  }
  return { recent, usage, forms };
}

export interface PlanCheckInput {
  plan: Plan | null | undefined;
  voice: Voice | null | undefined;
  references: References | null | undefined;
  /** Propostas anteriores (a atual já fora). */
  history: HistoryEntry[];
  /** Exige `abertura_escolhida` (depois da escolha das 3 aberturas). */
  requireChosenOpening?: boolean;
  /** Primeira proposta da casa: histórico vazio não barra. */
  firstProject?: boolean;
}

export function checkPlan(input: PlanCheckInput): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  const voice = checkVoice(input.voice, out);
  const refs = checkReferences(input.references, out);
  if (!input.history.length && !input.firstProject) {
    out.erros.push("histórico de blocos vazio: sem as propostas anteriores a trava anti-repetição não funciona");
  }

  const pl = input.plan;
  if (!pl) {
    out.erros.push("plano não existe");
    return out;
  }
  if (!has(pl.ideia_central)) out.erros.push("sem ideia_central");
  if (pl.evidencia_ideia.filter(has).length < 2) {
    out.erros.push("a ideia central precisa de 2 evidências reais da loja");
  }
  if (!pl.esqueleto_de || !refs.has(pl.esqueleto_de) || !has(pl.o_que_do_esqueleto)) {
    out.erros.push("diga qual referência define o esqueleto (esqueleto_de) e o que vem dela");
  }
  if (input.requireChosenOpening && !has(pl.abertura_escolhida)) {
    out.erros.push("o usuário ainda não escolheu a abertura (abertura_escolhida)");
  }

  const { recent, usage, forms } = historyUsage(input.history);

  const html = pl.blocos.filter((b) => b.tipo === "html");
  if (html.length > MAX_HTML && !has(pl.autorizado_mais_blocos)) {
    out.erros.push(`${html.length} blocos HTML; o máximo é ${MAX_HTML} (menos e melhor), salvo autorizado_mais_blocos`);
  }
  const withRef = html.filter((b) => has(b.referencia));
  if (html.length && withRef.length * 2 < html.length) {
    out.erros.push(`só ${withRef.length} de ${html.length} blocos HTML nascem de uma referência; o mínimo é metade`);
  }

  const seq: Array<{ mecanismo: string }> = [];
  const seen: string[] = [];
  for (const b of pl.blocos) {
    const n = b.id || "?";
    if (!b.tipo || !(PLAN_BLOCK_TYPES as readonly string[]).includes(b.tipo)) {
      out.erros.push(`${n}: tipo inválido`);
      continue;
    }
    if (b.tipo !== "html") {
      seq.push({ mecanismo: b.tipo });
      if (b.tipo === "beneficios" && !has(b.autorizado)) {
        out.erros.push(
          `${n}: faixa de benefícios aparece em toda proposta; só com pedido do usuário ou se ele já tiver escolhido manter (autorizado)`,
        );
      }
      continue;
    }
    for (const c of ["arquivo", "mecanismo", "forma", "duvida", "evidencia", "so_desta_loja"] as const) {
      if (!has(b[c])) out.erros.push(`${n}: falta "${c}"`);
    }
    const m = b.mecanismo ?? "";
    const base = baseMechanism(b);
    if (!isMechanism(base)) {
      out.erros.push(
        `${n}: mecanismo "${m}" fora do vocabulário (novo exige "parecido_com"): ${MECHANISM_IDS.join(", ")}`,
      );
      continue;
    }
    seq.push({ mecanismo: base });
    if (has(b.referencia) && !refs.has(b.referencia!)) {
      out.erros.push(`${n}: referência ${b.referencia} não existe nas referências`);
    }
    const ok = has(b.autorizado);
    const used = usage.get(base) ?? 0;
    const needs = NEEDS_USER_REQUEST[base];
    if (needs && !ok) {
      out.erros.push(`${n}: "${base}" não entra por padrão (${needs}); precisa de pedido do usuário`);
    } else if (used >= SATURATED && !ok) {
      out.erros.push(`${n}: "${base}" já está em ${used} dos últimos ${recent.length} projetos; troque ou peça autorização`);
    } else if (used) {
      out.avisos.push(`${n}: "${base}" já apareceu em ${used} projeto(s) recentes; a forma tem de ser outra`);
    }
    for (const [f, q] of forms.get(base) ?? []) {
      if (sequenceRatio(f.toLowerCase(), (b.forma ?? "").toLowerCase()) > FORM_SIMILAR && !ok) {
        out.erros.push(`${n}: forma quase igual à de ${q} ("${f}")`);
      }
    }
    if (seen.includes(base)) out.erros.push(`${n}: dois blocos com o mesmo mecanismo "${base}" na mesma home`);
    seen.push(base);

    const o = String(b.origem_titulo ?? "");
    if (o.startsWith("voz:")) {
      if (!voice.has(o.slice(4).trim())) out.erros.push(`${n}: origem_titulo ${o} não existe na voz`);
    } else if (!(o === "sem-titulo" || (o.startsWith("fato:") && has(o.slice(5))))) {
      out.erros.push(`${n}: título sem origem (voz:N, fato:fonte ou sem-titulo)`);
    }
  }

  const mine = homeOrder(seq);
  for (const r of input.history) {
    const s = sequenceRatio(mine, homeOrder(r.blocos));
    const pct = `${Math.round(s * 100)}%`;
    if (s >= SIMILAR) out.erros.push(`ordem da home ${pct} igual à de ${r.projeto}; refaça o esqueleto`);
    else if (s >= SIMILAR - 0.08) out.avisos.push(`ordem da home ${pct} parecida com a de ${r.projeto}`);
  }
  return out;
}

/** Só a parte de voz e referências (fim dos passos 1 e 2 da skill). */
export function checkVoiceAndReferences(voice: Voice | null | undefined, references: References | null | undefined): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  checkVoice(voice, out);
  checkReferences(references, out);
  return out;
}
