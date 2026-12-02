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

/** Quando o plano foi gerado (`geradoEm`); sem ele, a última gravação da linha. */
export function planDate(geradoEm: string | undefined, updatedAt: Date): Date {
  const d = geradoEm ? new Date(geradoEm) : null;
  return d && !isNaN(d.getTime()) ? d : updatedAt;
}

/**
 * `before`: só entram planos gerados antes disto (o momento em que o plano atual foi gerado).
 * A data é a do plano, não a da linha: gravar outra etapa da outra proposta não a tira do histórico.
 */
export function historyFromRows(rows: ReadonlyArray<WorkflowPlanRow>, currentPreviewId?: string, before?: Date): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const r of rows) {
    if (r.previewId === currentPreviewId || r.plan == null) continue;
    const parsed = PlanSchema.safeParse(r.plan);
    if (!parsed.success) continue;
    const date = planDate(parsed.data.geradoEm, r.updatedAt);
    if (before && date >= before) continue;
    const blocos = planToHistoryBlocks(parsed.data);
    if (!blocos.length) continue;
    out.push({ projeto: r.storeName, data: date.toISOString(), blocos });
  }
  return out;
}

type HistoryDb = Pick<PrismaClient, "proposalWorkflow">;

export interface LoadedHistory {
  history: HistoryEntry[];
  /**
   * Nenhuma outra proposta tem plano com blocos (antes de `before`): histórico vazio não barra.
   * Sai do mesmo conjunto do histórico; plano inválido ou sem blocos não conta como proposta anterior.
   */
  firstProject: boolean;
}

export async function loadHistory(db: HistoryDb, currentPreviewId?: string, before?: Date): Promise<LoadedHistory> {
  const rows = await db.proposalWorkflow.findMany({
    select: { previewId: true, plan: true, updatedAt: true, preview: { select: { storeName: true } } },
    orderBy: { updatedAt: "asc" },
  });
  const mapped = rows.map((r) => ({ previewId: r.previewId, plan: r.plan, updatedAt: r.updatedAt, storeName: r.preview.storeName }));
  const history = historyFromRows(mapped, currentPreviewId, before);
  return { history, firstProject: history.length === 0 };
}
