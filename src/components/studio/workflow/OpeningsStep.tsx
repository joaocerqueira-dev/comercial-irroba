"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import type { Opening } from "@/lib/proposal/schemas";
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
  onDirty: (dirty: boolean) => void;
}

type OpeningId = Opening["id"];

const AXIS_LABELS: Record<Opening["eixo"], string> = {
  composicao: "composição",
  foto: "uso da foto",
  tipografia: "tipografia",
};

/** Etapa 5: três aberturas desenhadas a partir do plano; o usuário escolhe uma. */
export function OpeningsStep({ previewId, view, busy, hasTextAi, save, onUpdated, onDirty }: Props) {
  const openings = view.openings;
  const [choice, setChoice] = useState<OpeningId | "">(openings?.escolhida ?? "");
  const [progress, setProgress] = useState<StreamProgress | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const firstType = view.plan?.blocos[0]?.tipo;
  const stale = view.checks.aberturas.erros.some((e) => e.startsWith("o plano mudou"));
  const refName = (id: string | undefined) => {
    if (!id) return "nenhuma";
    const site = view.planIds.referencias.find((r) => r.id === /^R\d+/.exec(id)?.[0]);
    const item = view.planIds.referencias.find((r) => r.id === id);
    return [id, site?.texto, item && item !== site ? item.texto : ""].filter(Boolean).join(" · ");
  };

  const generate = async () => {
    if (openings && !window.confirm("Gerar de novo troca as três aberturas e desfaz a escolha. Continuar?")) return;
    setError("");
    setNotices([]);
    setProgress({ message: "Começando...", progress: 1 });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await runStream(`/api/previews/${previewId}/workflow/openings`, {}, {
        signal: controller.signal,
        onProgress: setProgress,
        onWarning: (m) => setNotices((prev) => [...prev, m]),
      });
      setChoice(next.openings?.escolhida ?? "");
      onUpdated(next);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Não foi possível gerar as aberturas.");
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  const pick = (id: OpeningId) => {
    setChoice(id);
    onDirty(id !== openings?.escolhida);
  };

  return (
    <fieldset disabled={progress !== null} className="min-w-0 space-y-6">
      <div className="space-y-3">
        <p className="max-w-prose text-sm text-zinc-700">
          {firstType === "banner"
            ? "O plano abre a home com o Banner v2 do Lime. Aqui saem três variações dele (foto, título e botão), sem HTML."
            : "O plano abre a home com um bloco de Conteúdo HTML. Aqui saem três versões bem diferentes dele, cada uma de uma referência."}{" "}
          Escolha a que segue para a home.
        </p>
        {stale && (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            O plano mudou depois destas aberturas. Gere de novo para que elas sigam o plano atual.
          </p>
        )}
        {hasTextAi ? (
          <button type="button" disabled={busy} className={openings ? secondaryButton : primaryButton} onClick={() => void generate()}>
            {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {openings ? "Gerar de novo" : "Gerar as três aberturas"}
          </button>
        ) : (
          <p className="text-sm text-zinc-700">Cadastre sua chave em Minha IA para gerar as aberturas.</p>
        )}
        {progress && <ProgressBar value={progress} />}
        <Notices items={notices} />
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </div>

      {openings && openings.opcoes.length > 0 && (
        <div role="radiogroup" aria-label="Abertura escolhida" className="grid gap-4 xl:grid-cols-3">
          {openings.opcoes.map((o) => (
            <article
              key={o.id}
              className={`min-w-0 space-y-3 rounded-xl border p-4 ${choice === o.id ? "border-brand-500 ring-2 ring-brand-500/20" : "border-zinc-200"}`}
            >
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="radio" name="abertura" value={o.id} checked={choice === o.id} onChange={() => pick(o.id)} />
                Abertura {o.id}
              </label>
              {o.capturas.length > 0 ? (
                <div className="grid grid-cols-[1fr_88px] items-start gap-2">
                  <img src={`${o.capturas[0]}?w=960`} loading="lazy" alt={`Abertura ${o.id} no computador`} className="max-h-80 w-full rounded border border-zinc-200 object-cover object-top" />
                  {o.capturas[1] && (
                    <img src={`${o.capturas[1]}?w=320`} loading="lazy" alt={`Abertura ${o.id} no celular`} className="max-h-80 w-full rounded border border-zinc-200 object-cover object-top" />
                  )}
                </div>
              ) : (
                <p className="rounded border border-dashed border-zinc-300 p-6 text-center text-xs text-zinc-600">Sem captura</p>
              )}
              <dl className="space-y-1 text-sm">
                <div>
                  <dt className="inline font-semibold">Referência: </dt>
                  <dd className="inline text-zinc-700">{refName(o.referencia)}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">Composição: </dt>
                  <dd className="inline text-zinc-700">{o.composicao ?? "não descrita"}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">Difere em: </dt>
                  <dd className="inline text-zinc-700">{AXIS_LABELS[o.eixo]}</dd>
                </div>
                <div>
                  <dt className="inline font-semibold">Título: </dt>
                  <dd className="inline text-zinc-700">
                    {o.titulo ? `"${o.titulo}"` : "sem título"} {o.origem_titulo ? `(${o.origem_titulo})` : "(sem origem)"}
                  </dd>
                </div>
                {o.banner && (
                  <div>
                    <dt className="inline font-semibold">Banner: </dt>
                    <dd className="inline text-zinc-700">foto {o.banner.foto}, botão &quot;{o.banner.cta}&quot;</dd>
                  </div>
                )}
              </dl>
              {o.avisos.length > 0 && (
                <ul className="ml-4 list-disc text-xs text-amber-900">
                  {o.avisos.map((a) => <li key={a}>{a}</li>)}
                </ul>
              )}
            </article>
          ))}
        </div>
      )}

      <CheckList check={view.checks.aberturas} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !choice} className={secondaryButton} onClick={() => choice && void save({ abertura: choice })}>
          Salvar
        </button>
        <button
          type="button"
          disabled={busy || !choice}
          className={primaryButton}
          onClick={() => choice && void save({ abertura: choice, approve: "aberturas" })}
        >
          Aprovar abertura
        </button>
      </div>
    </fieldset>
  );
}
