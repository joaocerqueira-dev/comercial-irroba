"use client";

import { useEffect, useRef, useState } from "react";
import { initialBriefing } from "@/lib/proposal/briefing";
import { HumanQuestions, type HumanAnswers } from "./HumanQuestions";
import { Notices, ProgressBar } from "./ProgressBar";
import { runStream, type StreamProgress } from "./runStream";
import { inputClass, labelClass, primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

interface Props {
  previewId: string;
  view: WorkflowView;
  busy: boolean;
  save: (patch: WorkflowPatch) => Promise<boolean>;
  onReady: (view: WorkflowView, notices: string[]) => void;
  onSkip: () => void;
}

const answered = (v: WorkflowView) => Boolean(v.briefing?.sentirEm5s?.trim() && v.briefing?.problemaReal?.trim());

/** Preparação automática: captura a loja, preenche o briefing e busca referências, nessa ordem. */
export function Preparation({ previewId, view, busy, save, onReady, onSkip }: Props) {
  const [answers, setAnswers] = useState<HumanAnswers>({
    sentirEm5s: view.briefing?.sentirEm5s ?? "",
    problemaReal: view.briefing?.problemaReal ?? "",
    lojasAdmiradas: view.briefing?.lojasAdmiradas ?? "",
  });
  const ready = answered(view);
  const [attempt, setAttempt] = useState(0);
  const [progress, setProgress] = useState<StreamProgress>({ message: "Começando...", progress: 1 });
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const hasIdentity = useRef(Boolean(view.identity));

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const seen: string[] = [];
    const onWarning = (m: string) => {
      seen.push(m);
      setNotices([...seen]);
    };
    const run = async () => {
      setError("");
      try {
        const base = `/api/previews/${previewId}/workflow`;
        let next: WorkflowView = view;
        if (!hasIdentity.current) {
          next = await runStream(`${base}/identity`, {}, {
            signal: controller.signal,
            onWarning,
            onProgress: (p) => setProgress({ message: p.message, progress: p.progress * 0.5 }),
          });
          hasIdentity.current = true;
        }
        // Referência que falha não desfaz o resto: dá para buscar de novo na etapa dela
        const refs = await runStream(`${base}/references`, {}, {
          signal: controller.signal,
          onWarning,
          onProgress: (p) => setProgress({ message: p.message, progress: 50 + p.progress * 0.5 }),
        }).catch((err: unknown) => {
          if (!controller.signal.aborted) onWarning(err instanceof Error ? err.message : "A busca de referências falhou.");
          return null;
        });
        if (!controller.signal.aborted) onReadyRef.current(refs ?? next, seen);
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "A preparação falhou.");
      }
    };
    // Adiado: no StrictMode o efeito roda duas vezes e só a segunda deve chamar o servidor
    const timer = setTimeout(() => void run(), 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `view` só muda aqui pelo próprio fluxo; recomeçar é só por `attempt`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, attempt, previewId]);

  if (!ready) {
    return (
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save({ briefing: { ...initialBriefing(answers), ...view.briefing, ...answers } });
        }}
      >
        <p className="max-w-prose text-sm text-zinc-700">
          Responda o que só você sabe. Modelo de negócio, público, voz, fotos e referências são coletados da loja.
        </p>
        <HumanQuestions value={answers} onChange={setAnswers} disabled={busy} inputClassName={inputClass} labelClassName={labelClass} />
        <button type="submit" disabled={busy || !answers.sentirEm5s.trim() || !answers.problemaReal.trim()} className={primaryButton}>
          Começar
        </button>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-base font-bold">Preparando a proposta</h2>
      <p className="max-w-prose text-sm text-zinc-700">
        Lendo a loja atual, preenchendo o briefing e buscando referências. Costuma levar de três a seis minutos. Deixe esta página aberta.
      </p>
      {error ? (
        <>
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryButton} onClick={() => setAttempt((n) => n + 1)}>Tentar de novo</button>
            <button type="button" className={secondaryButton} onClick={onSkip}>Preencher à mão</button>
          </div>
        </>
      ) : (
        <ProgressBar value={progress} />
      )}
      <Notices items={notices} />
    </div>
  );
}
