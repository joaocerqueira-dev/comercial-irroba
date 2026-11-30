/** Leitura e gravação do ProposalWorkflow (servidor). */
import type { z } from "zod";
import { prisma } from "@/lib/db";
import { BriefingSchema, IdentitySchema, ReferencesSchema, VoiceSchema, WorkflowStageSchema, type WorkflowStage } from "./schemas";
import { checkStages, settle, type WorkflowData } from "./stages";

export interface Workflow extends WorkflowData {
  stage: WorkflowStage;
}

function read<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.output<S> | null {
  const r = schema.safeParse(raw);
  return r.success ? r.data : null;
}

export async function loadWorkflow(previewId: string): Promise<Workflow> {
  const row = await prisma.proposalWorkflow.findUnique({ where: { previewId } });
  return {
    stage: read(WorkflowStageSchema, row?.stage) ?? "briefing",
    briefing: read(BriefingSchema, row?.briefing),
    identity: read(IdentitySchema, row?.identity),
    voice: read(VoiceSchema, row?.voice),
    references: read(ReferencesSchema, row?.references),
  };
}

/** Grava só as colunas informadas e reposiciona a etapa se uma trava já aprovada quebrou. */
export async function saveWorkflow(previewId: string, current: Workflow, patch: Partial<Workflow>): Promise<Workflow> {
  const next: Workflow = { ...current, ...patch };
  next.stage = settle(next.stage, checkStages(next));
  const data = {
    stage: next.stage,
    ...(patch.briefing ? { briefing: patch.briefing as object } : {}),
    ...(patch.identity ? { identity: patch.identity as object } : {}),
    ...(patch.voice ? { voice: patch.voice as object } : {}),
    ...(patch.references ? { references: patch.references as object } : {}),
  };
  await prisma.proposalWorkflow.upsert({ where: { previewId }, create: { previewId, ...data }, update: data });
  return next;
}

/** O que a tela recebe: estado e travas. */
export function workflowView(w: Workflow) {
  return { ...w, checks: checkStages(w) };
}
