/**
 * Etapas do modo Proposta Lime, sem as travas: é o que a tela (navegador) importa.
 * As travas (stages.ts) puxam módulos de servidor, como o hash do plano.
 */
import { WORKFLOW_STAGES, type WorkflowStage } from "./schemas";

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

/** Etapas que já têm tela (e trava). */
export const READY_STAGES = ["briefing", "identidade", "referencias", "plano", "aberturas", "home", "conferencia", "entrega"] as const;
export type ReadyStage = (typeof READY_STAGES)[number];

const index = (s: WorkflowStage) => WORKFLOW_STAGES.indexOf(s);
export const isReached = (current: WorkflowStage, stage: WorkflowStage) => index(current) >= index(stage);

/** Próxima etapa depois de aprovar; nunca volta quem já passou dali. Depois da última, fica nela. */
export function advance(current: WorkflowStage, approved: ReadyStage): WorkflowStage {
  const next = index(approved) + 1;
  if (next >= WORKFLOW_STAGES.length) return current;
  return index(current) >= next ? current : WORKFLOW_STAGES[next];
}
