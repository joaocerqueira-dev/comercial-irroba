"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { isMechanism, MECHANISMS } from "@/lib/proposal/mechanisms";
import { OUTSIDE } from "@/lib/proposal/references";
import { CheckList } from "./CheckList";
import { Notices, ProgressBar } from "./ProgressBar";
import { runStream, type StreamProgress } from "./runStream";
import { inputClass, labelClass, primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

interface Props {
  previewId: string;
  view: WorkflowView;
  busy: boolean;
  save: (patch: WorkflowPatch) => Promise<boolean>;
  onUpdated: (view: WorkflowView) => void;
  onDirty: (dirty: boolean) => void;
}

/** Etapa 3: sites de referência, com capturas, ideias de visual e a escolha do esqueleto. */
export function ReferencesStep({ previewId, view, busy, save, onUpdated, onDirty }: Props) {
  const refs = view.references?.referencias ?? [];
  const chosen = view.references?.escolha;
  const [esqueleto, setEsqueleto] = useState(chosen?.esqueleto ?? "");
  const [itens, setItens] = useState<Set<string>>(new Set(chosen?.itens ?? []));
  const [observacao, setObservacao] = useState(chosen?.observacao ?? "");
  const [links, setLinks] = useState("");
  const [fora, setFora] = useState(false);
  const [progress, setProgress] = useState<StreamProgress | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const leftOut = (view.references?.candidatas ?? []).filter((c) => c.motivo);

  const patch = (): WorkflowPatch => ({ escolha: { esqueleto, itens: [...itens], observacao } });
  const toggle = (id: string) => {
    setItens((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    onDirty(true);
  };

  const run = async (body: { links?: string; fora?: boolean }) => {
    if (!body.links && refs.length && !window.confirm("Buscar de novo troca todas as referências e apaga a sua escolha. Continuar?")) return;
    setError("");
    setNotices([]);
    setProgress({ message: "Começando...", progress: 1 });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      // Guarda a escolha em andamento: incluir links não pode perdê-la
      if (body.links && refs.length && !(await save(patch()))) return;
      const next = await runStream(`/api/previews/${previewId}/workflow/references`, body, {
        signal: controller.signal,
        onProgress: setProgress,
        onWarning: (m) => setNotices((prev) => [...prev, m]),
      });
      setEsqueleto(next.references?.escolha?.esqueleto ?? "");
      setItens(new Set(next.references?.escolha?.itens ?? []));
      setLinks("");
      setFora(false);
      onUpdated(next);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "A busca falhou.");
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  return (
    <fieldset disabled={progress !== null} className="min-w-0 space-y-6">
      <div className="space-y-3">
        <p className="max-w-prose text-sm text-zinc-700">
          Escolha uma referência para o esqueleto (a ordem e o ritmo da home) e as ideias que servem para esta loja. Elas inspiram; nada é copiado.
        </p>
        <button type="button" disabled={busy} className={refs.length ? secondaryButton : primaryButton} onClick={() => void run({})}>
          {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {refs.length ? "Buscar de novo" : "Buscar referências"}
        </button>
        {progress && <ProgressBar value={progress} />}
        <Notices items={notices} />
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </div>

      <ul className="space-y-4">
        {refs.map((r, i) => {
          const id = `R${i + 1}`;
          return (
            <li key={(r.url ?? "") + id} className="space-y-3 rounded-xl border border-zinc-200 p-4">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="text-base font-bold">{id}. {r.nome}</h2>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-700">
                  {r.origem === "informada" ? "Link informado" : r.tipo === OUTSIDE ? "Fora do segmento" : "Loja parecida"}
                </span>
                {r.origem === "informada" && r.tipo === OUTSIDE && (
                  <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-700">Fora do segmento</span>
                )}
              </div>
              <p className="break-all text-xs text-zinc-600">
                <a href={r.url} target="_blank" rel="noopener noreferrer" className="underline">{r.url}</a> ({r.achada_em})
              </p>
              {r.erro && <p className="text-sm text-rose-700">Não foi possível capturar: {r.erro}</p>}
              {r.capturas.length > 0 && (
                <div className="flex items-start gap-3">
                  {r.capturas.map((c, j) => (
                    <a key={c} href={c} target="_blank" rel="noopener noreferrer" className={`block max-h-80 overflow-hidden rounded-lg border border-zinc-200 ${j ? "w-24" : "min-w-0 flex-1"}`}>
                      <img src={`${c}?w=${j ? 320 : 960}`} alt={`${r.nome} no ${j ? "celular" : "computador"}`} loading="lazy" className="w-full" />
                    </a>
                  ))}
                </div>
              )}
              {r.ideias.length > 0 && (
                <fieldset>
                  <legend className="text-sm font-semibold">Ideias de visual</legend>
                  {r.ideias.map((idea, j) => {
                    const item = `${id}.v${j + 1}`;
                    return (
                      <label key={item} className="mt-1 flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-1" checked={itens.has(item)} onChange={() => toggle(item)} />
                        {idea}
                      </label>
                    );
                  })}
                </fieldset>
              )}
              {r.mecanismos.length > 0 && (
                <fieldset>
                  <legend className="text-sm font-semibold">Mecanismos</legend>
                  {r.mecanismos.map((m, j) => {
                    const item = `${id}.${j + 1}`;
                    return (
                      <label key={item} className="mt-1 flex items-start gap-2 text-sm">
                        <input type="checkbox" className="mt-1" checked={itens.has(item)} onChange={() => toggle(item)} />
                        <span><b>{m}</b>{isMechanism(m) && `: ${MECHANISMS[m]}`}</span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
              {r.blocos.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-semibold">Blocos na ordem da página ({r.blocos.length})</summary>
                  <ol className="ml-5 mt-1 list-decimal text-zinc-700">
                    {r.blocos.map((b, j) => <li key={j}>{b.composicao}{b.funcao ? ` (${b.funcao})` : ""}</li>)}
                  </ol>
                </details>
              )}
              {r.nao_serve && <p className="text-sm text-zinc-700"><b>Não serve:</b> {r.nao_serve}</p>}
              {!r.erro && (
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="radio"
                    name="esqueleto"
                    checked={esqueleto === id}
                    onChange={() => {
                      setEsqueleto(id);
                      onDirty(true);
                    }}
                  />
                  Usar {id} como esqueleto
                </label>
              )}
            </li>
          );
        })}
      </ul>

      {leftOut.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Sites encontrados que ficaram de fora ({leftOut.length})</summary>
          <ul className="mt-1 space-y-1 text-zinc-700">
            {leftOut.map((c) => (
              <li key={c.url} className="break-words">
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="underline">{c.nome}</a>
                {c.tipo === OUTSIDE && " (fora do segmento)"}: {c.motivo}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="space-y-3 rounded-xl border border-zinc-200 p-4">
        <Field label="Incluir links de lojas ou sites" labelClassName={labelClass}>
          <textarea rows={2} maxLength={2000} className={inputClass} value={links} onChange={(e) => setLinks(e.target.value)} />
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={fora} onChange={(e) => setFora(e.target.checked)} />
          São de fora do segmento da loja (museu, revista, restaurante, marca de outro produto)
        </label>
        <button type="button" disabled={busy || !links.trim()} className={secondaryButton} onClick={() => void run({ links, fora })}>
          Estudar estes links
        </button>
      </div>

      {refs.length > 0 && (
        <Field label="Observação sobre a escolha (opcional)" labelClassName={labelClass}>
          <textarea
            rows={2}
            maxLength={1000}
            className={inputClass}
            value={observacao}
            onChange={(e) => {
              setObservacao(e.target.value);
              onDirty(true);
            }}
          />
        </Field>
      )}

      <CheckList check={view.checks.referencias} />
      {refs.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className={secondaryButton} onClick={() => void save(patch())}>Salvar</button>
          <button type="button" disabled={busy} className={primaryButton} onClick={() => void save({ ...patch(), approve: "referencias" })}>
            Aprovar e continuar
          </button>
        </div>
      )}
    </fieldset>
  );
}
