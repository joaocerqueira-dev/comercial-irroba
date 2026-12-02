/** Leitura e gravação do ProposalWorkflow (servidor). */
import type { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { storeFacts, type StoreFact } from "@/lib/ai/identity-analyst";
import { parseStoredBlueprint } from "@/lib/previews/repository";
import { ExtractedStoreDataSchema, type ExtractedStoreData, type StoreBlueprint } from "@/lib/types/blueprint";
import { homeView } from "./home";
import { loadHistory } from "./history";
import { draftFromPlan, planIds } from "./plan-draft";
import { BriefingSchema, IdentitySchema, OpeningsSchema, PlanSchema, ReferencesSchema, ReviewSchema, SummarySchema, VoiceSchema, WorkflowStageSchema, type WorkflowStage } from "./schemas";
import { checkStages, settle, type WorkflowData } from "./stages";

export interface Workflow extends WorkflowData {
  stage: WorkflowStage;
  /** Da proposta (StorePreview), não gravados aqui. */
  storeName: string;
  slug: string;
  sourceUrl?: string;
  blueprint: StoreBlueprint | null;
  /** Dados extraídos da loja (servidor apenas: nunca vão para a tela). */
  extracted?: ExtractedStoreData | null;
  /** Fatos citáveis da loja (F1, F2…), os mesmos que a IA da identidade viu. */
  facts: StoreFact[];
}

function read<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.output<S> | null {
  const r = schema.safeParse(raw);
  return r.success ? r.data : null;
}

export async function loadWorkflow(previewId: string): Promise<Workflow> {
  const [row, preview] = await Promise.all([
    prisma.proposalWorkflow.findUnique({ where: { previewId } }),
    prisma.storePreview.findUnique({ where: { id: previewId }, select: { storeName: true, slug: true, sourceUrl: true, extractedData: true, blueprint: true } }),
  ]);
  const plan = read(PlanSchema, row?.plan);
  const identity = read(IdentitySchema, row?.identity);
  // O histórico para no momento em que o plano foi gerado: outra proposta salva depois não muda a trava deste
  const generated = plan?.geradoEm ? new Date(plan.geradoEm) : undefined;
  const { history, firstProject } = await loadHistory(prisma, previewId, generated && !isNaN(generated.getTime()) ? generated : undefined);
  const extracted = ExtractedStoreDataSchema.safeParse(preview?.extractedData);
  return {
    stage: read(WorkflowStageSchema, row?.stage) ?? "briefing",
    briefing: read(BriefingSchema, row?.briefing),
    identity,
    voice: read(VoiceSchema, row?.voice),
    references: read(ReferencesSchema, row?.references),
    plan,
    openings: read(OpeningsSchema, row?.openings),
    review: read(ReviewSchema, row?.review),
    summary: read(SummarySchema, row?.summary),
    history,
    firstProject,
    storeName: preview?.storeName ?? "",
    slug: preview?.slug ?? "",
    sourceUrl: preview?.sourceUrl ?? "",
    extracted: extracted.success ? extracted.data : null,
    blueprint: preview?.blueprint ? parseStoredBlueprint(preview.blueprint) : null,
    facts: identity ? storeFacts(identity, extracted.success ? extracted.data.products : [], preview?.sourceUrl ?? "") : [],
  };
}

/** Grava só as colunas informadas e reposiciona a etapa se uma trava já aprovada quebrou. */
export async function saveWorkflow(
  previewId: string,
  current: Workflow,
  patch: Partial<Workflow>,
  /** Cliente de uma `prisma.$transaction`, para gravar junto com outra mudança. */
  db: Pick<Prisma.TransactionClient, "proposalWorkflow"> = prisma,
): Promise<Workflow> {
  const next: Workflow = { ...current, ...patch };
  next.stage = settle(next.stage, checkStages(next));
  const data = {
    stage: next.stage,
    ...(patch.briefing ? { briefing: patch.briefing as object } : {}),
    ...(patch.identity ? { identity: patch.identity as object } : {}),
    ...(patch.voice ? { voice: patch.voice as object } : {}),
    ...(patch.references ? { references: patch.references as object } : {}),
    ...(patch.plan ? { plan: patch.plan as object } : {}),
    ...(patch.openings ? { openings: patch.openings as object } : {}),
    ...(patch.review ? { review: patch.review as object } : {}),
    ...(patch.summary ? { summary: patch.summary as object } : {}),
  };
  await db.proposalWorkflow.upsert({ where: { previewId }, create: { previewId, ...data }, update: data });
  return next;
}

/**
 * O que a tela recebe: estado, travas e os ids que o plano pode apontar.
 * O histórico de outras propostas não vai para o navegador; só os avisos da trava.
 */
export function workflowView(w: Workflow) {
  const { stage, briefing, identity, voice, references, plan, openings, firstProject, storeName } = w;
  const review = w.review ?? null;
  const summary = w.summary ?? null;
  const ids = planIds(w, w.facts);
  const checks = checkStages(w);
  const concluida = isConcluded(stage, summary, checks.entrega);
  return {
    stage, briefing, identity, voice, references, plan, openings, review, summary, concluida, firstProject, storeName,
    home: homeView(plan, w.blueprint, w.slug), planIds: ids, planDraft: w.plan ? draftFromPlan(w.plan, ids) : null, checks,
  };
}

/** Concluída: está na entrega, com a data gravada e sem erro na trava da entrega. */
export function isConcluded(stage: WorkflowStage, summary: Workflow["summary"], entrega: { erros: string[] }): boolean {
  return stage === "entrega" && Boolean(summary?.concluidaEm) && entrega.erros.length === 0;
}

/** Para o estúdio: a proposta deste preview está concluída? Só carrega tudo quando pode estar. */
export async function isProposalDone(previewId: string): Promise<boolean> {
  const row = await prisma.proposalWorkflow.findUnique({ where: { previewId }, select: { stage: true, summary: true } });
  if (row?.stage !== "entrega" || !read(SummarySchema, row.summary)?.concluidaEm) return false;
  const w = await loadWorkflow(previewId);
  return isConcluded(w.stage, w.summary, checkStages(w).entrega);
}
