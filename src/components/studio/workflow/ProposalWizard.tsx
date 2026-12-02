"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, Lock } from "lucide-react";
import { WORKFLOW_STAGES, type WorkflowStage } from "@/lib/proposal/schemas";
import { isReached, READY_STAGES, STAGE_LABELS, type ReadyStage } from "@/lib/proposal/stage-list";
import { BriefingStep } from "./BriefingStep";
import { IdentityStep } from "./IdentityStep";
import { Preparation } from "./Preparation";
import { PlanStep } from "./PlanStep";
import { OpeningsStep } from "./OpeningsStep";
import { HomeStep } from "./HomeStep";
import { ReviewStep } from "./ReviewStep";
import { DeliveryStep } from "./DeliveryStep";
import { Notices } from "./ProgressBar";
import { ReferencesStep } from "./ReferencesStep";
import type { WorkflowPatch, WorkflowView } from "./types";

interface Props {
  previewId: string;
  storeName: string;
  sourceUrl: string;
  hasTextAi: boolean;
  initial: WorkflowView;
}

const isReady = (s: WorkflowStage): s is ReadyStage => (READY_STAGES as readonly string[]).includes(s);
const LEAVE = "Há alterações não salvas nesta etapa. Deseja sair e descartá-las?";
const ddmm = (iso: string | undefined) => {
  const d = new Date(iso ?? "");
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });
};

/** Assistente do modo Proposta Lime. Cada etapa só abre depois que a anterior foi aprovada. */
export function ProposalWizard({ previewId, storeName, sourceUrl, hasTextAi, initial }: Props) {
  const [view, setView] = useState(initial);
  const [open, setOpen] = useState<WorkflowStage>(initial.stage);
  // Sem captura, o assistente começa pela preparação automática
  const [preparing, setPreparing] = useState(!initial.identity && initial.stage === "briefing");
  const [notices, setNotices] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async (patch: WorkflowPatch): Promise<boolean> => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/previews/${previewId}/workflow`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => null);
      // 409 com pendências também traz o estado: o rascunho já foi salvo
      if (data?.checks) {
        setView(data as WorkflowView);
        setDirty(false);
      }
      if (!res.ok) throw new Error(data?.error ?? "Não foi possível salvar.");
      const next = data as WorkflowView;
      if (patch.approve) setOpen(next.stage);
      setMessage({
        kind: "ok",
        text: patch.approve === "entrega" ? "Proposta concluída." : patch.approve ? `Etapa ${STAGE_LABELS[patch.approve]} aprovada.` : "Salvo.",
      });
      return true;
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Não foi possível salvar." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const go = (s: WorkflowStage) => {
    if (s === open || (dirty && !window.confirm(LEAVE))) return;
    setDirty(false);
    setMessage(null);
    setNotices([]);
    setOpen(s);
  };

  return (
    <div className="min-h-screen bg-irroba-surface text-irroba-ink">
      <header className="border-b border-zinc-200 bg-white px-4 py-3">
        <Link
          href={`/studio/${previewId}`}
          onClick={(e) => {
            if (dirty && !window.confirm(LEAVE)) e.preventDefault();
          }}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-600 hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao estúdio
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="font-heading text-xl font-bold">Proposta Lime: {storeName}</h1>
          {view.concluida && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 ring-1 ring-emerald-200">
              <CheckCircle2 className="h-3.5 w-3.5" /> Concluída em {ddmm(view.summary?.concluidaEm)}
            </span>
          )}
        </div>
        <p className="truncate text-sm text-zinc-500">{sourceUrl}</p>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 p-4 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Etapas da proposta" className="min-w-0">
          <ol className="flex gap-2 overflow-x-auto lg:flex-col">
            {WORKFLOW_STAGES.map((s, i) => {
              const reached = isReached(view.stage, s);
              const done = reached && s !== view.stage;
              return (
                <li key={s} className="shrink-0">
                  <button
                    type="button"
                    disabled={!reached || preparing}
                    aria-current={open === s ? "step" : undefined}
                    onClick={() => go(s)}
                    className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold ${
                      open === s ? "bg-white text-brand-700 ring-1 ring-brand-200" : "text-zinc-700 hover:bg-white disabled:text-zinc-500"
                    }`}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-zinc-300 text-xs">
                      {done ? <Check className="h-3.5 w-3.5" /> : reached ? i + 1 : <Lock className="h-3 w-3" />}
                    </span>
                    {STAGE_LABELS[s]}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <main className="min-w-0 space-y-4 rounded-2xl border border-zinc-200 bg-white p-5">
          {message && (
            <p
              role={message.kind === "error" ? "alert" : "status"}
              className={`rounded-xl border p-3 text-sm ${
                message.kind === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              {message.text}
            </p>
          )}
          <Notices items={notices} />
          {preparing && (
            <Preparation
              previewId={previewId}
              view={view}
              busy={busy}
              save={save}
              onSkip={() => setPreparing(false)}
              onReady={(next, warnings) => {
                setView(next);
                setNotices(warnings);
                setMessage(null);
                setPreparing(false);
              }}
            />
          )}
          {!preparing && open === "briefing" && <BriefingStep view={view} busy={busy} save={save} onDirty={setDirty} />}
          {!preparing && open === "identidade" && (
            <IdentityStep
              previewId={previewId}
              view={view}
              busy={busy}
              hasTextAi={hasTextAi}
              dirty={dirty}
              save={save}
              onDirty={setDirty}
              onCaptured={(next) => {
                setView(next);
                setDirty(false);
              }}
            />
          )}
          {!preparing && open === "referencias" && (
            <ReferencesStep
              previewId={previewId}
              view={view}
              busy={busy}
              save={save}
              onDirty={setDirty}
              onUpdated={(next) => {
                setView(next);
                setDirty(false);
              }}
            />
          )}
          {!preparing && open === "plano" && (
            <PlanStep
              previewId={previewId}
              view={view}
              busy={busy}
              hasTextAi={hasTextAi}
              save={save}
              onDirty={setDirty}
              onUpdated={(next) => {
                setView(next);
                setDirty(false);
              }}
            />
          )}
          {!preparing && open === "aberturas" && (
            <OpeningsStep
              previewId={previewId}
              view={view}
              busy={busy}
              hasTextAi={hasTextAi}
              save={save}
              onDirty={setDirty}
              onUpdated={(next) => {
                setView(next);
                setDirty(false);
              }}
            />
          )}
          {!preparing && open === "home" && (
            <HomeStep
              previewId={previewId}
              view={view}
              busy={busy}
              hasTextAi={hasTextAi}
              save={save}
              onUpdated={(next) => {
                setView(next);
                setDirty(false);
              }}
            />
          )}
          {!preparing && open === "conferencia" && (
            <ReviewStep
              previewId={previewId}
              view={view}
              busy={busy}
              hasTextAi={hasTextAi}
              save={save}
              onDirty={setDirty}
              onUpdated={(next) => {
                setView(next);
                setDirty(false);
              }}
            />
          )}
          {!preparing && open === "entrega" && (
            <DeliveryStep
              previewId={previewId}
              storeName={storeName}
              view={view}
              busy={busy}
              hasTextAi={hasTextAi}
              save={save}
              onDirty={setDirty}
              onUpdated={(next) => {
                setView(next);
                setDirty(false);
              }}
            />
          )}
          {!isReady(open) && <p className="text-sm text-zinc-700">A etapa {STAGE_LABELS[open]} ainda não está disponível.</p>}
        </main>
      </div>
    </div>
  );
}
