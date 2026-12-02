/** Travas de cada etapa do modo Proposta Lime: uma etapa só libera a próxima sem erros. */
import { checkPlan, checkReferences, checkVoice, has, type CheckResult } from "./plan-check";
import { WORKFLOW_STAGES, type Briefing, type HistoryEntry, type Identity, type Plan, type References, type Voice, type WorkflowStage } from "./schemas";

export const STAGE_LABELS: Record<WorkflowStage, string> = {
  briefing: "Briefing",
  identidade: "Identidade e voz",
  referencias: "Referências",
  plano: "Plano",
  aberturas: "Três aberturas",
  home: "Home",
  conferencia: "Conferência",
  entrega: "Entrega",
};

/** Etapas que já têm tela. As demais chegam nas próximas entregas. */
export const READY_STAGES = ["briefing", "identidade", "referencias", "plano"] as const;
export type ReadyStage = (typeof READY_STAGES)[number];

const REQUIRED_BRIEFING: ReadonlyArray<[keyof Briefing, string]> = [
  ["modeloNegocio", "modelo de negócio"],
  ["publico", "público"],
  ["sentirEm5s", "o que a cliente precisa sentir em 5 segundos"],
  ["naoPodeMudar", "o que não pode mudar"],
  ["direcaoCor", "direção de cor"],
  ["imagens", "artes atuais ou novas"],
  ["versoes", "quantas versões"],
  ["problemaReal", "problema real da loja"],
];

/** Colunas JSON da etapa, já validadas. */
export interface WorkflowData {
  briefing: Briefing | null;
  identity: Identity | null;
  voice: Voice | null;
  references: References | null;
  plan: Plan | null;
  /** Propostas anteriores ao plano atual (não é gravado). */
  history: HistoryEntry[];
  /** Nenhuma outra proposta tem plano: histórico vazio não barra (não é gravado). */
  firstProject: boolean;
}

export function checkBriefing(b: Briefing | null): CheckResult {
  const erros = REQUIRED_BRIEFING.filter(([k]) => !has(b?.[k])).map(([, label]) => `Falta responder: ${label}`);
  if (b?.direcaoCor === "ajuste" && !has(b.direcaoCorDetalhe)) erros.push("Falta responder: qual ajuste de cor");
  const avisos: string[] = [];
  if (b?.suposicoes?.length) avisos.push(`${b.suposicoes.length} resposta(s) marcada(s) como suposição: confirme com o lojista`);
  return { erros, avisos };
}

const SOCIAL = /instagram|facebook|tiktok|youtube|redes/i;

export function checkIdentity({ briefing, identity, voice }: Pick<WorkflowData, "briefing" | "identity" | "voice">): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  if (!identity) {
    out.erros.push("Capture a identidade da loja");
    return out;
  }
  if (identity.paleta.fundos.length + identity.paleta.botoes.length < 2) out.erros.push("Menos de 2 cores medidas na loja");
  for (const p of identity.promessas) {
    if (p.situacao === "conflito" && !has(p.decisao)) out.erros.push(`Promessa de ${p.tipo} não bate entre as páginas: diga o que usar`);
    if (p.situacao === "uma-fonte" && !has(p.decisao)) out.avisos.push(`Promessa de ${p.tipo} só aparece em um lugar: confirme antes de usar`);
  }
  checkVoice(voice, out);
  if (briefing?.podeUsarRedes === false && voice?.frases.some((f) => SOCIAL.test(f.fonte ?? ""))) {
    out.erros.push("O briefing não autoriza usar redes, mas há frase com fonte em rede social");
  }
  if (!identity.fotos.some((f) => f.classe)) out.avisos.push("Nenhuma foto classificada em A, B ou C");
  else if (!identity.fotos.some((f) => f.classe === "A")) out.avisos.push("Nenhuma foto A: a ideia não pode depender de foto grande");
  const sem = identity.fotos.filter((f) => !f.classe).length;
  if (sem && sem < identity.fotos.length) out.avisos.push(`${sem} foto(s) sem classificação`);
  if (!has(identity.desenhoMarca)) out.avisos.push("Descreva o desenho das letras do logo: é daí que sai a fonte da proposta");
  return out;
}

export function checkReferencesStage(refs: References | null): CheckResult {
  const out: CheckResult = { erros: [], avisos: [] };
  if (!refs?.referencias.length) {
    out.erros.push("Busque as referências ou informe links");
    return out;
  }
  const ids = checkReferences(refs, out);
  refs.referencias.forEach((r, i) => r.ideias.forEach((_, j) => ids.add(`R${i + 1}.v${j + 1}`)));
  const { esqueleto, itens = [] } = refs.escolha ?? {};
  if (!esqueleto || !/^R\d+$/.test(esqueleto) || !ids.has(esqueleto)) out.erros.push("Escolha qual referência define o esqueleto da home");
  if (!itens.some((i) => ids.has(i))) out.erros.push("Escolha ao menos uma ideia ou mecanismo das referências");
  return out;
}

/** Trava do plano (checar_plano.py) e o esqueleto, que tem de ser o escolhido nas referências. */
export function checkPlanStage(data: WorkflowData): CheckResult {
  const out = checkPlan({
    plan: data.plan,
    voice: data.voice,
    references: data.references,
    history: data.history,
    firstProject: data.firstProject,
  });
  const chosen = data.references?.escolha?.esqueleto;
  if (data.plan && chosen && data.plan.esqueleto_de !== chosen) {
    out.erros.push(`o esqueleto do plano (${data.plan.esqueleto_de ?? "nenhum"}) difere da escolha nas referências (${chosen}); salve ou gere o plano de novo`);
  }
  if (data.plan && !(data.plan.tema?.fundo && data.plan.tema.fonteTitulo)) out.avisos.push("Escolha a cor de fundo e a fonte do título do tema");
  return out;
}

export function checkStages(data: WorkflowData): Record<ReadyStage, CheckResult> {
  return {
    briefing: checkBriefing(data.briefing),
    identidade: checkIdentity(data),
    referencias: checkReferencesStage(data.references),
    plano: checkPlanStage(data),
  };
}

const index = (s: WorkflowStage) => WORKFLOW_STAGES.indexOf(s);
export const isReached = (current: WorkflowStage, stage: WorkflowStage) => index(current) >= index(stage);

/** Próxima etapa depois de aprovar; nunca volta quem já passou dali. */
export function advance(current: WorkflowStage, approved: ReadyStage): WorkflowStage {
  const next = index(approved) + 1;
  return index(current) >= next ? current : WORKFLOW_STAGES[next];
}

/** Editou algo e a trava de uma etapa já aprovada deixou de passar: volta para ela. */
export function settle(current: WorkflowStage, checks: Record<ReadyStage, CheckResult>): WorkflowStage {
  const broken = READY_STAGES.find((s) => index(s) < index(current) && checks[s].erros.length > 0);
  return broken ?? current;
}
