/**
 * Histórico de blocos das propostas anteriores (substitui o historico/blocos.json da skill).
 * Vem dos planos gravados em ProposalWorkflow; é o que alimenta a trava anti-repetição.
 */
import type { PrismaClient } from "@prisma/client";
import { planToHistoryBlocks } from "./plan-check";
import { PlanSchema, type HistoryEntry } from "./schemas";

export interface WorkflowPlanRow {
  previewId: string;
  plan: unknown;
  updatedAt: Date;
  storeName: string;
}

/** `before`: só entram propostas salvas antes disto (o momento em que o plano atual foi gerado). */
export function historyFromRows(rows: ReadonlyArray<WorkflowPlanRow>, currentPreviewId?: string, before?: Date): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const r of rows) {
    if (r.previewId === currentPreviewId || r.plan == null) continue;
    if (before && r.updatedAt >= before) continue;
    const parsed = PlanSchema.safeParse(r.plan);
    if (!parsed.success) continue;
    const blocos = planToHistoryBlocks(parsed.data);
    if (!blocos.length) continue;
    out.push({ projeto: r.storeName, data: r.updatedAt.toISOString(), blocos });
  }
  return out;
}

type HistoryDb = Pick<PrismaClient, "proposalWorkflow">;

export interface LoadedHistory {
  history: HistoryEntry[];
  /** Nenhuma outra proposta tem plano (antes de `before`): histórico vazio não barra. */
  firstProject: boolean;
}

export async function loadHistory(db: HistoryDb, currentPreviewId?: string, before?: Date): Promise<LoadedHistory> {
  const rows = await db.proposalWorkflow.findMany({
    select: { previewId: true, plan: true, updatedAt: true, preview: { select: { storeName: true } } },
    orderBy: { updatedAt: "asc" },
  });
  const mapped = rows.map((r) => ({ previewId: r.previewId, plan: r.plan, updatedAt: r.updatedAt, storeName: r.preview.storeName }));
  const others = mapped.filter((r) => r.previewId !== currentPreviewId && r.plan != null && (!before || r.updatedAt < before));
  return { history: historyFromRows(mapped, currentPreviewId, before), firstProject: others.length === 0 };
}
