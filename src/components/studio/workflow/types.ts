import type { CheckResult } from "@/lib/proposal/plan-check";
import type { Briefing, Identity, References, Voice, WorkflowStage } from "@/lib/proposal/schemas";
import type { ReadyStage } from "@/lib/proposal/stages";

/** Resposta de /api/previews/[id]/workflow. */
export interface WorkflowView {
  stage: WorkflowStage;
  briefing: Briefing | null;
  identity: Identity | null;
  voice: Voice | null;
  references: References | null;
  checks: Record<ReadyStage, CheckResult>;
}

export interface WorkflowPatch {
  briefing?: Briefing;
  voice?: Voice;
  identity?: {
    desenhoMarca?: string;
    fotos?: Array<{ url: string; classe: "A" | "B" | "C" | null }>;
    promessas?: Array<{ tipo: Identity["promessas"][number]["tipo"]; decisao: string }>;
  };
  escolha?: { esqueleto: string; itens: string[]; observacao?: string };
  approve?: ReadyStage;
}

export const inputClass =
  "w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20";
export const labelClass = "mb-1 block text-sm font-semibold text-zinc-800";
export const primaryButton =
  "inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-700 disabled:opacity-50";
export const secondaryButton =
  "inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:border-brand-200 disabled:opacity-50";
