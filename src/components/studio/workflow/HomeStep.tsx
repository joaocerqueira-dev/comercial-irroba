"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Loader2, Sparkles } from "lucide-react";
import { CheckList } from "./CheckList";
import { Notices, ProgressBar } from "./ProgressBar";
import { runStream, type StreamProgress } from "./runStream";
import { primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

interface Props {
  previewId: string;
  view: WorkflowView;
  busy: boolean;
  hasTextAi: boolean;
  save: (patch: WorkflowPatch) => Promise<boolean>;
  onUpdated: (view: WorkflowView) => void;
}

export const REPLACE_WARNING =
  "Montar a home substitui a página inicial deste preview: as edições feitas no editor (ordem, seções, textos e blocos da home) serão substituídas. Marca, logo, produtos, categorias e rodapé continuam.";

/** Etapa 6: a home sai do plano e da abertura escolhida, direto no preview. */
export function HomeStep({ previewId, view, busy, hasTextAi, save, onUpdated }: Props) {
  const home = view.home;
  const [progress, setProgress] = useState<StreamProgress | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const build = async () => {
    if (!window.confirm(`${REPLACE_WARNING} Continuar?`)) return;
    setError("");
    setNotices([]);
    setProgress({ message: "Começando...", progress: 1 });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await runStream(`/api/previews/${previewId}/workflow/home`, {}, {
        signal: controller.signal,
        onProgress: setProgress,
        onWarning: (m) => setNotices((prev) => [...prev, m]),
      });
      onUpdated(next);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Não foi possível montar a home.");
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  return (
    <fieldset disabled={progress !== null} className="min-w-0 space-y-6">
      <div className="space-y-3">
        <p className="max-w-prose text-sm text-zinc-700">
          A home sai do plano aprovado, na ordem dele, com a abertura escolhida no topo. A IA só escolhe os produtos das listas, as fotos dos
          banners e escreve os blocos HTML que não são a abertura.
        </p>
        <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {REPLACE_WARNING}
        </p>
        {hasTextAi ? (
          <button type="button" disabled={busy} className={home?.montada ? secondaryButton : primaryButton} onClick={() => void build()}>
            {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {home?.montada ? "Montar de novo" : "Montar a home"}
          </button>
        ) : (
          <p className="text-sm text-zinc-700">Cadastre sua chave em Minha IA para montar a home.</p>
        )}
        {progress && <ProgressBar value={progress} />}
        <Notices items={notices} />
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </div>

      {home && home.secoes.length > 0 && (
        <section aria-label="Seções da home" className="space-y-2">
          <h2 className="text-sm font-bold text-zinc-800">Seções, na ordem do plano</h2>
          <ol className="space-y-2">
            {home.secoes.map((s, i) => (
              <li key={s.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border border-zinc-200 px-3 py-2 text-sm">
                <span className="font-semibold text-zinc-800">
                  {i + 1}. {s.titulo || s.mecanismo || s.blockId}
                </span>
                <span className="text-zinc-600">{s.recurso}</span>
                {s.abertura && <span className="text-xs font-semibold text-brand-700">abertura escolhida</span>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {home?.montada && (
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href={`/studio/${previewId}`} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
            Abrir no editor
          </Link>
          {home.slug && (
            <a href={`/render/${home.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
              Ver a prévia <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      <CheckList check={view.checks.home} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !home?.montada} className={primaryButton} onClick={() => void save({ approve: "home" })}>
          Aprovar home
        </button>
      </div>
    </fieldset>
  );
}
