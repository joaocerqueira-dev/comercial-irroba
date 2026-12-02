/** Leitura e gravação do ProposalWorkflow (servidor). */
import type { z } from "zod";
import { prisma } from "@/lib/db";
import { storeFacts, type StoreFact } from "@/lib/ai/identity-analyst";
import { parseStoredBlueprint } from "@/lib/previews/repository";
import { ExtractedStoreDataSchema, type StoreBlueprint } from "@/lib/types/blueprint";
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
  blueprint: StoreBlueprint | null;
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
    blueprint: preview?.blueprint ? parseStoredBlueprint(preview.blueprint) : null,
    facts: identity ? storeFacts(identity, extracted.success ? extracted.data.products : [], preview?.sourceUrl ?? "") : [],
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
    ...(patch.plan ? { plan: patch.plan as object } : {}),
    ...(patch.openings ? { openings: patch.openings as object } : {}),
    ...(patch.review ? { review: patch.review as object } : {}),
    ...(patch.summary ? { summary: patch.summary as object } : {}),
  };
  await prisma.proposalWorkflow.upsert({ where: { previewId }, create: { previewId, ...data }, update: data });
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
  // A trava da entrega chega na fatia E; até lá, concluída é a entrega com a data gravada
  const concluida = stage === "entrega" && Boolean(summary?.concluidaEm);
  return {
    stage, briefing, identity, voice, references, plan, openings, review, summary, concluida, firstProject, storeName,
    home: homeView(plan, w.blueprint, w.slug), planIds: ids, planDraft: w.plan ? draftFromPlan(w.plan, ids) : null, checks: checkStages(w),
  };
}
