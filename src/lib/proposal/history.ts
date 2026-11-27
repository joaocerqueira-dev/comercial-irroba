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

export function historyFromRows(rows: ReadonlyArray<WorkflowPlanRow>, currentPreviewId?: string): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const r of rows) {
    if (r.previewId === currentPreviewId || r.plan == null) continue;
    const parsed = PlanSchema.safeParse(r.plan);
    if (!parsed.success) continue;
    const blocos = planToHistoryBlocks(parsed.data);
    if (!blocos.length) continue;
    out.push({ projeto: r.storeName, data: r.updatedAt.toISOString(), blocos });
  }
  return out;
}

type HistoryDb = Pick<PrismaClient, "proposalWorkflow">;

export async function loadHistory(db: HistoryDb, currentPreviewId?: string): Promise<HistoryEntry[]> {
  const rows = await db.proposalWorkflow.findMany({
    select: { previewId: true, plan: true, updatedAt: true, preview: { select: { storeName: true } } },
    orderBy: { updatedAt: "asc" },
  });
  return historyFromRows(
    rows.map((r) => ({ previewId: r.previewId, plan: r.plan, updatedAt: r.updatedAt, storeName: r.preview.storeName })),
    currentPreviewId,
  );
}
