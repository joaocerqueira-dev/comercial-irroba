"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Download, FileText, Loader2, Sparkles, Trash2 } from "lucide-react";
import type { Summary } from "@/lib/proposal/schemas";
import { formatImagePrompts, formatSummaryMarkdown, markdownFileName } from "@/lib/proposal/summary-format";
import type { TasteKind } from "@/lib/proposal/taste";
import { CheckList } from "./CheckList";
import { Notices, ProgressBar } from "./ProgressBar";
import { runStream, type StreamProgress } from "./runStream";
import { inputClass, labelClass, primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

interface Props {
  previewId: string;
  storeName: string;
  view: WorkflowView;
  busy: boolean;
  hasTextAi: boolean;
  save: (patch: WorkflowPatch) => Promise<boolean>;
  onUpdated: (view: WorkflowView) => void;
  onDirty: (dirty: boolean) => void;
}

const KIND_LABELS: Record<TasteKind, string> = {
  aprovado: "Aprovado (repetir o princípio, nunca a forma)",
  reprovado: "Reprovado (não repetir)",
  "so-uma-loja": "Pedido de uma loja só (não vira regra)",
};
const KIND_SHORT: Record<TasteKind, string> = { aprovado: "aprovado", reprovado: "reprovado", "so-uma-loja": "só uma loja" };

const day = (iso: string | undefined) => {
  const d = new Date(iso ?? "");
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
};

/** Baixa um texto como arquivo .md, gerado no navegador. */
function downloadMarkdown(text: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function MarkdownActions({ label, text, fileName, onCopied }: { label: string; text: string; fileName: string; onCopied: (ok: boolean) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        className={secondaryButton}
        onClick={() => {
          if (!navigator.clipboard) return onCopied(false);
          navigator.clipboard.writeText(text).then(
            () => onCopied(true),
            () => onCopied(false),
          );
        }}
      >
        <Copy className="h-4 w-4" /> Copiar {label}
      </button>
      <button type="button" className={secondaryButton} onClick={() => downloadMarkdown(text, fileName)}>
        <Download className="h-4 w-4" /> Baixar {label} (.md)
      </button>
    </div>
  );
}

function SummaryView({ summary }: { summary: Summary }) {
  return (
    <div className="space-y-4 text-sm text-zinc-800">
      <div>
        <h3 className="font-bold">Estrutura da home</h3>
        <ol className="ml-5 list-decimal">
          {summary.estrutura.map((s) => (
            <li key={s.secao}>
              {s.titulo || s.secao} <span className="text-zinc-600">· {s.recurso}</span>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h3 className="font-bold">Paleta e fonte</h3>
        <ul className="flex flex-wrap gap-2">
          {summary.paleta.map((c) => (
            <li key={`${c.papel}-${c.hex}`} className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2 py-1 text-xs">
              <span aria-hidden className="h-4 w-4 rounded border border-zinc-300" style={{ background: c.hex }} />
              {c.papel}: {c.hex}
              {c.id && <span className="text-zinc-600">({c.id})</span>}
            </li>
          ))}
        </ul>
        {(summary.fonte.titulo || summary.fonte.texto) && (
          <p className="mt-1">
            Fonte: {[summary.fonte.titulo && `títulos em ${summary.fonte.titulo}`, summary.fonte.texto && `textos em ${summary.fonte.texto}`].filter(Boolean).join(", ")}
            {summary.fonte.motivo && <span className="text-zinc-700">. {summary.fonte.motivo}</span>}
          </p>
        )}
      </div>
      <div>
        <h3 className="font-bold">Menu</h3>
        <p className="break-words">{summary.menu.ordem.length ? summary.menu.ordem.join(" · ") : "A mesma ordem da loja."}</p>
        {summary.menu.criar.length > 0 && <p className="text-amber-900">Criar no cadastro: {summary.menu.criar.join(", ")}</p>}
      </div>
      {summary.promessas.length > 0 && (
        <div>
          <h3 className="font-bold">Promessas para confirmar</h3>
          <ul className="ml-5 list-disc">
            {summary.promessas.map((p) => (
              <li key={p.tipo}>
                {p.tipo} ({p.situacao === "conflito" ? "não bate entre as páginas" : "uma fonte só"}): {p.decisao ?? "nada decidido"}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h3 className="font-bold">O que não foi verificado</h3>
        <ul className="ml-5 list-disc">
          {summary.naoVerificado.map((n) => (
            <li key={n} className="break-words">{n}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Etapa 8: resumo da entrega, prompts de imagem, vereditos de gosto e conclusão. */
export function DeliveryStep({ previewId, storeName, view, busy, hasTextAi, save, onUpdated, onDirty }: Props) {
  const summary = view.summary ?? null;
  const [progress, setProgress] = useState<StreamProgress | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [kind, setKind] = useState<TasteKind>("aprovado");
  const [reason, setReason] = useState("");
  const [principle, setPrinciple] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const run = async () => {
    setError("");
    setNotices([]);
    setProgress({ message: "Começando...", progress: 1 });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      onUpdated(
        await runStream(`/api/previews/${previewId}/workflow/delivery`, {}, {
          signal: controller.signal,
          onProgress: setProgress,
          onWarning: (m) => setNotices((prev) => [...prev, m]),
        }),
      );
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Não foi possível montar a entrega.");
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  const suggest = async () => {
    setError("");
    setSuggesting(true);
    try {
      const res = await fetch(`/api/previews/${previewId}/workflow/verdict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, reason, principle }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? "Não foi possível sugerir.");
      setPrinciple(String(data.principle ?? ""));
      onDirty(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível sugerir.");
    } finally {
      setSuggesting(false);
    }
  };

  const record = async () => {
    if (await save({ veredito: { kind, principle: principle.trim(), reason: reason.trim() } })) {
      setReason("");
      setPrinciple("");
      onDirty(false);
    }
  };

  const check = view.checks.entrega;
  const summaryMd = summary ? formatSummaryMarkdown(summary, storeName) : "";
  const promptsMd = summary?.promptsImagem ? formatImagePrompts(summary.promptsImagem, storeName) : "";
  const onCopied = (what: string) => (ok: boolean) => setCopied(ok ? `${what} copiado.` : "Não foi possível copiar; use o download.");

  return (
    <fieldset disabled={progress !== null} className="min-w-0 space-y-6">
      <div className="space-y-3">
        <p className="max-w-prose text-sm text-zinc-700">
          O resumo junta o que foi decidido (estrutura, paleta, menu, promessas) e o que não foi verificado. Os vereditos entram no gosto, que vale
          para todas as próximas propostas: escreva o motivo com as suas palavras e o princípio sem nada da loja.
        </p>
        <button type="button" disabled={busy} className={summary ? secondaryButton : primaryButton} onClick={() => void run()}>
          {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
          {summary ? "Gerar o resumo de novo" : "Gerar o resumo"}
        </button>
        {view.briefing?.imagens === "novas" && !hasTextAi && (
          <p className="text-sm text-zinc-700">Cadastre sua chave em Minha IA para gerar os prompts das artes novas.</p>
        )}
        {progress && <ProgressBar value={progress} />}
        <Notices items={notices} />
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {copied && <p role="status" className="text-sm text-emerald-700">{copied}</p>}
      </div>

      {summary && (
        <section aria-label="Resumo da entrega" className="min-w-0 space-y-3">
          <h2 className="text-sm font-bold text-zinc-800">Resumo · gerado em {day(summary.geradoEm)}</h2>
          <SummaryView summary={summary} />
          <MarkdownActions label="resumo" text={summaryMd} fileName={markdownFileName("resumo", storeName)} onCopied={onCopied("Resumo")} />
        </section>
      )}

      {summary?.promptsImagem && (
        <section aria-label="Prompts de imagem" className="min-w-0 space-y-3">
          <h2 className="text-sm font-bold text-zinc-800">Prompts de imagem ({summary.promptsImagem.imagens.length})</h2>
          <ol className="space-y-2 text-sm">
            {summary.promptsImagem.imagens.map((img) => (
              <li key={img.arquivo} className="rounded-lg border border-zinc-200 p-3">
                <p className="break-words font-semibold text-zinc-800">
                  {String(img.n).padStart(2, "0")} · {img.bloco} · <code>{img.arquivo}</code> · {img.proporcao} ({img.largura} × {img.altura})
                </p>
                <p className="break-words text-zinc-700">{img.cena} {img.cantoLivre}</p>
              </li>
            ))}
          </ol>
          <MarkdownActions label="prompts" text={promptsMd} fileName={markdownFileName("prompts", storeName)} onCopied={onCopied("Prompts")} />
        </section>
      )}

      {summary && (
        <section aria-label="Vereditos de gosto" className="min-w-0 space-y-3">
          <h2 className="text-sm font-bold text-zinc-800">Veredito de gosto</h2>
          <div>
            <label htmlFor="veredito-tipo" className={labelClass}>
              Tipo
            </label>
            <select
              id="veredito-tipo"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as TasteKind);
                onDirty(true);
              }}
              className={inputClass}
            >
              {(Object.keys(KIND_LABELS) as TasteKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="veredito-motivo" className={labelClass}>
              Motivo, com as suas palavras
            </label>
            <textarea
              id="veredito-motivo"
              maxLength={500}
              rows={2}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                onDirty(true);
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="veredito-principio" className={labelClass}>
              Princípio (vale para todas as propostas, sem nada da loja)
            </label>
            <textarea
              id="veredito-principio"
              maxLength={300}
              rows={2}
              value={principle}
              onChange={(e) => {
                setPrinciple(e.target.value);
                onDirty(true);
              }}
              className={inputClass}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {hasTextAi && (
              <button type="button" disabled={busy || suggesting || reason.trim().length < 2} className={secondaryButton} onClick={() => void suggest()}>
                {suggesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Sugerir
              </button>
            )}
            <button
              type="button"
              disabled={busy || reason.trim().length < 2 || principle.trim().length < 3}
              className={secondaryButton}
              onClick={() => void record()}
            >
              Registrar veredito
            </button>
          </div>
          {summary.vereditos.length > 0 ? (
            <ul className="space-y-2 text-sm">
              {summary.vereditos.map((v) => (
                <li key={v.id} className="flex items-start justify-between gap-2 rounded-lg border border-zinc-200 p-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-zinc-800">
                      <span className="mr-2 text-xs font-bold text-brand-700">{KIND_SHORT[v.kind]}</span>
                      {v.principle}
                    </p>
                    <p className="break-words text-zinc-700">&quot;{v.reason}&quot;</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Remover veredito: ${v.principle}`}
                    className="shrink-0 rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 hover:text-rose-700"
                    onClick={() => {
                      if (window.confirm("Remover este veredito do gosto? Ele deixa de valer para as próximas propostas.")) void save({ removerVeredito: v.id });
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-zinc-700">Nenhum veredito registrado nesta proposta.</p>
          )}
        </section>
      )}

      <CheckList check={check} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !summary} className={primaryButton} onClick={() => void save({ approve: "entrega" })}>
          Concluir proposta
        </button>
      </div>
    </fieldset>
  );
}
