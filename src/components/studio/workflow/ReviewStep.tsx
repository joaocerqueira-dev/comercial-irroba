"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import type { Review } from "@/lib/proposal/schemas";
import { CheckList } from "./CheckList";
import { Notices, ProgressBar } from "./ProgressBar";
import { runStream, type StreamProgress } from "./runStream";
import { inputClass, labelClass, primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

interface Props {
  previewId: string;
  view: WorkflowView;
  busy: boolean;
  hasTextAi: boolean;
  save: (patch: WorkflowPatch) => Promise<boolean>;
  onUpdated: (view: WorkflowView) => void;
  onDirty: (dirty: boolean) => void;
}

const day = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
};

interface Column {
  key: string;
  titulo: string;
  src?: string;
}

/** Folha lado a lado: colunas de 300 px na mesma escala, cortadas no topo, com rolagem horizontal própria. */
function Sheet({ label, columns }: { label: string; columns: Column[] }) {
  return (
    <section aria-label={label} className="min-w-0 space-y-2">
      <h3 className="text-sm font-bold text-zinc-800">{label}</h3>
      <div className="max-w-full overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-50 p-2" tabIndex={0}>
        <ul className="flex w-max gap-3">
          {columns.map((c, i) => (
            <li key={c.key} className="w-[300px] shrink-0 space-y-1">
              <p className={`text-xs font-semibold ${i === 0 ? "text-brand-700" : "text-zinc-700"}`}>{c.titulo}</p>
              <div className="h-[560px] overflow-hidden rounded border border-zinc-200 bg-white">
                {c.src ? (
                  <img src={`${c.src}?w=480`} loading="lazy" alt={c.titulo} className="block w-full" />
                ) : (
                  <p className="p-6 text-center text-xs text-zinc-600">Sem captura</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Tests({ title, items, name }: { title: string; items: Review["logoTrocado"]; name: (id: string) => string }) {
  if (!items.length) return null;
  return (
    <div className="space-y-1">
      <h4 className="text-sm font-semibold text-zinc-800">{title}</h4>
      <ul className="space-y-1 text-sm">
        {items.map((t) => (
          <li key={t.secao} className="rounded-lg border border-zinc-200 px-3 py-2">
            <span className={`mr-2 text-xs font-bold ${t.passa ? "text-emerald-700" : "text-rose-700"}`}>{t.passa ? "passa" : "não passa"}</span>
            <span className="font-semibold text-zinc-800">{name(t.secao)}</span>
            {t.porque && <span className="text-zinc-700">: {t.porque}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Etapa 7: a home ao lado das anteriores e das referências, os testes por seção e a confirmação. */
export function ReviewStep({ previewId, view, busy, hasTextAi, save, onUpdated, onDirty }: Props) {
  const review = view.review ?? null;
  const [nota, setNota] = useState(review?.nota ?? "");
  const [contestacao, setContestacao] = useState(review?.contestacao ?? "");
  const [progress, setProgress] = useState<StreamProgress | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const sections = new Map((view.home?.secoes ?? []).map((s) => [s.id, s]));
  const name = (id: string) => {
    const s = sections.get(id);
    return s ? `${s.titulo || s.mecanismo || s.blockId} (${s.recurso})` : id;
  };
  const check = view.checks.conferencia;
  const edits = () => ({ nota, contestacao });

  const run = async () => {
    if (review && !window.confirm("Conferir de novo troca a conferência atual e desfaz a confirmação. Continuar?")) return;
    setError("");
    setNotices([]);
    setProgress({ message: "Começando...", progress: 1 });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await runStream(`/api/previews/${previewId}/workflow/review`, {}, {
        signal: controller.signal,
        onProgress: setProgress,
        onWarning: (m) => setNotices((prev) => [...prev, m]),
      });
      setNota(next.review?.nota ?? "");
      setContestacao(next.review?.contestacao ?? "");
      onUpdated(next);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Não foi possível fazer a conferência.");
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  const home = review?.capturas.home ?? [];
  const self: Column[] = [{ key: "home", titulo: "Esta proposta", src: home[0] }];
  if (home[1]) self.push({ key: "home-390", titulo: "Esta proposta no celular", src: home[1] });

  return (
    <fieldset disabled={progress !== null} className="min-w-0 space-y-6">
      <div className="space-y-3">
        <p className="max-w-prose text-sm text-zinc-700">
          A conferência fotografa a home como está no preview e coloca ao lado das últimas propostas e das referências. Olhe as folhas como
          quem reprovou a anterior: se parecer com uma delas, refaça. Explicar não resolve; contestar fica registrado no resumo.
        </p>
        {hasTextAi ? (
          <button type="button" disabled={busy} className={review ? secondaryButton : primaryButton} onClick={() => void run()}>
            {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            {review ? "Conferir de novo" : "Conferir"}
          </button>
        ) : (
          <p className="text-sm text-zinc-700">Cadastre sua chave em Minha IA para fazer a conferência.</p>
        )}
        {progress && <ProgressBar value={progress} />}
        <Notices items={notices} />
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </div>

      <section aria-label="Validador de entrega" className="space-y-2">
        <h2 className="text-sm font-bold text-zinc-800">Validador de entrega</h2>
        {view.checks.home.erros.length + view.checks.home.avisos.length ? (
          <CheckList check={view.checks.home} />
        ) : (
          <p className="text-sm text-zinc-700">Nenhum erro ou aviso na home.</p>
        )}
      </section>

      {review && (
        <>
          <Sheet
            label="Parece da mesma família?"
            columns={[...self, ...review.capturas.anteriores.map((a) => ({ key: a.id, titulo: `${a.id} · ${day(a.data)}`, src: a.captura }))]}
          />
          {review.capturas.referencias.length > 0 && (
            <Sheet label="Ao lado das referências" columns={[self[0], ...review.capturas.referencias.map((r) => ({ key: r.id, titulo: r.id, src: r.captura }))]} />
          )}

          <section aria-label="Resultado da conferência" className="space-y-4">
            {review.pareceCom.length > 0 ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                <p className="font-semibold">Parece com proposta anterior</p>
                <ul className="ml-4 list-disc">
                  {review.pareceCom.map((p) => (
                    <li key={p.id}>
                      {p.id}: {p.em}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-zinc-700">A IA não apontou semelhança com as propostas anteriores.</p>
            )}
            {review.referencias.length > 0 && (
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-zinc-800">O que se reconhece das referências</h4>
                <ul className="ml-4 list-disc text-sm text-zinc-700">
                  {review.referencias.map((r) => (
                    <li key={r.id}>
                      {r.id}: {r.reconhece}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <Tests title="Teste do logo trocado" items={review.logoTrocado} name={name} />
            <Tests title="Textos sem o logo" items={review.textosSemLogo} name={name} />
            {review.maisFraco && (
              <div className="rounded-xl border border-zinc-200 p-3 text-sm">
                <p className="font-semibold text-zinc-800">Bloco mais fraco: {name(review.maisFraco.secao)}</p>
                <p className="text-zinc-700">{review.maisFraco.porque}</p>
                {review.maisFraco.sugestao && <p className="text-zinc-700">O que fazer: {review.maisFraco.sugestao}</p>}
              </div>
            )}
            {review.avisos.length > 0 && (
              <ul className="ml-4 list-disc text-xs text-amber-900">
                {review.avisos.map((a) => <li key={a}>{a}</li>)}
              </ul>
            )}
            {review.confirmadaEm && <p className="text-sm font-semibold text-emerald-700">Confirmada em {day(review.confirmadaEm)}.</p>}
          </section>

          <div className="space-y-3">
            <div>
              <label htmlFor="revisao-nota" className={labelClass}>
                Nota da conferência
              </label>
              <textarea
                id="revisao-nota"
                maxLength={1000}
                rows={3}
                value={nota}
                onChange={(e) => {
                  setNota(e.target.value);
                  onDirty(true);
                }}
                className={inputClass}
              />
            </div>
            {(review.pareceCom.length > 0 || contestacao) && (
              <div>
                <label htmlFor="revisao-contestacao" className={labelClass}>
                  Por que a semelhança não vale (contestação)
                </label>
                <textarea
                  id="revisao-contestacao"
                  maxLength={1000}
                  rows={3}
                  value={contestacao}
                  onChange={(e) => {
                    setContestacao(e.target.value);
                    onDirty(true);
                  }}
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-zinc-600">Fica registrada e aparece no resumo como &quot;não verificado&quot;.</p>
              </div>
            )}
          </div>
        </>
      )}

      <CheckList check={check} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !review} className={secondaryButton} onClick={() => void save({ revisao: edits() })}>
          Salvar
        </button>
        <button type="button" disabled={busy || !review} className={secondaryButton} onClick={() => void save({ revisao: { ...edits(), confirmar: true } })}>
          Confirmar
        </button>
        <button type="button" disabled={busy || !review} className={primaryButton} onClick={() => void save({ revisao: edits(), approve: "conferencia" })}>
          Aprovar conferência
        </button>
      </div>
    </fieldset>
  );
}
