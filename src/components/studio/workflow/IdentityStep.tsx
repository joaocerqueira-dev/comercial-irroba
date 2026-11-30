"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { MIN_VOICE_PHRASES } from "@/lib/proposal/plan-check";
import type { Identity, Voice } from "@/lib/proposal/schemas";
import { readEventStream } from "@/lib/sse/readEventStream";
import { CheckList } from "./CheckList";
import { inputClass, labelClass, primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

type Phrase = Voice["frases"][number];
type PhotoClass = "A" | "B" | "C";

const PROMISE_LABEL = { frete: "Frete", parcelas: "Parcelas", pix: "Pix", cupom: "Cupom" } as const;
const SITUATION = {
  conferida: ["Confere em mais de um lugar", "bg-emerald-100 text-emerald-800"],
  "uma-fonte": ["Só em um lugar", "bg-amber-100 text-amber-800"],
  conflito: ["Não bate", "bg-rose-100 text-rose-800"],
} as const;

const nextId = (list: Phrase[]) => Math.max(0, ...list.map((f) => Number(f.id) || 0)) + 1;
const same = (a?: string, b?: string) => a?.trim().toLowerCase() === b?.trim().toLowerCase();
/** Caminho da página, para a fonte caber na tela. */
const shortSource = (s?: string) => (s ?? "").replace(/^https?:\/\/(www\.)?/, "").slice(0, 70);

function editsOf(identity: Identity | null) {
  return {
    desenhoMarca: identity?.desenhoMarca ?? "",
    fotos: Object.fromEntries((identity?.fotos ?? []).map((f) => [f.url, f.classe ?? null])) as Record<string, PhotoClass | null>,
    decisoes: Object.fromEntries((identity?.promessas ?? []).map((p) => [p.tipo, p.decisao ?? ""])) as Record<string, string>,
  };
}

interface Props {
  previewId: string;
  view: WorkflowView;
  busy: boolean;
  hasTextAi: boolean;
  dirty: boolean;
  save: (patch: WorkflowPatch) => Promise<boolean>;
  onCaptured: (view: WorkflowView) => void;
  onDirty: (dirty: boolean) => void;
}

/** Etapa 2: captura da loja, revisão do que foi medido e banco de voz. */
export function IdentityStep({ previewId, view, busy, hasTextAi, dirty, save, onCaptured, onDirty }: Props) {
  const identity = view.identity;
  const [voice, setVoice] = useState<Voice>(view.voice ?? { frases: [] });
  const [edits, setEdits] = useState(() => editsOf(identity));
  const [manualText, setManualText] = useState("");
  const [manualSource, setManualSource] = useState("");
  const [manualError, setManualError] = useState("");
  const [progress, setProgress] = useState<{ message: string; progress: number } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const changeVoice = (next: Voice) => {
    setVoice(next);
    onDirty(true);
  };
  const changeEdits = (next: Partial<typeof edits>) => {
    setEdits((prev) => ({ ...prev, ...next }));
    onDirty(true);
  };

  const capture = async () => {
    if (dirty && !(await save(currentPatch()))) return;
    setError("");
    setNotice("");
    setProgress({ message: "Começando...", progress: 1 });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch(`/api/previews/${previewId}/workflow/identity`, { method: "POST", signal: controller.signal });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? "Não foi possível iniciar a captura.");
      await readEventStream(res.body, ({ event, data }) => {
        if (event === "progress") setProgress({ message: String(data.message), progress: Number(data.progress) || 0 });
        if (event === "warning") setNotice(String(data.message));
        if (event === "error") throw new Error(String(data.message));
        if (event !== "done") return false;
        const next = data as unknown as WorkflowView;
        setVoice(next.voice ?? { frases: [] });
        setEdits(editsOf(next.identity));
        onCaptured(next);
        return true;
      });
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Falha na captura.");
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  const currentPatch = (): WorkflowPatch => ({
    voice,
    identity: identity
      ? {
          desenhoMarca: edits.desenhoMarca,
          fotos: identity.fotos.map((f) => ({ url: f.url, classe: edits.fotos[f.url] ?? null })),
          promessas: identity.promessas.map((p) => ({ tipo: p.tipo, decisao: edits.decisoes[p.tipo] ?? "" })),
        }
      : undefined,
  });

  const addManual = () => {
    const fonte = manualSource.trim();
    const lines = manualText.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!fonte || !lines.length) {
      setManualError("Informe as frases e de onde elas vieram.");
      return;
    }
    const frases = [...voice.frases];
    for (const frase of lines) {
      if (frases.some((f) => same(f.frase, frase))) continue;
      frases.push({ id: nextId(frases), frase: frase.slice(0, 500), fonte: fonte.slice(0, 200), origem: "manual" });
    }
    changeVoice({ ...voice, frases });
    setManualText("");
    setManualError("");
  };

  const captureButton = (
    <button type="button" disabled={busy || progress !== null} className={identity ? secondaryButton : primaryButton} onClick={() => void capture()}>
      {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
      {identity ? "Capturar de novo" : "Capturar a identidade da loja"}
    </button>
  );
  const feedback = (
    <>
      {progress && (
        <div role="status" className="space-y-1 text-sm text-zinc-700">
          <p>{progress.message}</p>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-200">
            <div className="h-full bg-brand-600 transition-all" style={{ width: `${progress.progress}%` }} />
          </div>
        </div>
      )}
      {notice && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{notice}</p>}
      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    </>
  );

  if (!identity) {
    return (
      <div className="space-y-4">
        <p className="max-w-prose text-sm text-zinc-700">
          O sistema abre a home, uma categoria, até dois produtos e páginas como sobre, trocas e entrega. Só lê: não clica nem
          põe nada no carrinho. Leva de um a três minutos.
        </p>
        {!hasTextAi && (
          <p className="text-sm text-zinc-700">
            Sem IA cadastrada, você escolhe as frases e classifica as fotos à mão.{" "}
            <Link href="/conta/ia" className="font-semibold text-brand-700 underline">Cadastrar em Minha IA</Link>
          </p>
        )}
        {captureButton}
        {feedback}
      </div>
    );
  }

  const good = voice.frases.filter((f) => f.frase?.trim() && f.fonte?.trim()).length;
  const unused = identity.frasesCandidatas.filter((c) => !voice.frases.some((f) => same(f.frase, c.frase)));

  return (
    <fieldset disabled={progress !== null} className="min-w-0 space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        {captureButton}
        <span className="text-sm text-zinc-600">
          Capturada em {new Date(identity.capturadaEm).toLocaleString("pt-BR")}: {identity.paginas.filter((p) => !p.erro).length} de{" "}
          {identity.paginas.length} páginas lidas
        </span>
      </div>
      {feedback}

      <section aria-labelledby="h-paleta" className="space-y-3">
        <h2 id="h-paleta" className="text-base font-bold">Cores, fontes e logo</h2>
        {(
          [
            ["Fundos", identity.paleta.fundos],
            ["Textos", identity.paleta.textos],
            ["Botões", identity.paleta.botoes],
            ["Artes", [...new Set(identity.paleta.artes.map((a) => a.hex))]],
          ] as const
        ).map(([label, colors]) =>
          colors.length ? (
            <div key={label} className="flex flex-wrap items-center gap-2 text-xs text-zinc-700">
              <span className="w-16 font-semibold">{label}</span>
              {colors.map((c) => (
                <span key={c} className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-1">
                  <span className="h-4 w-4 rounded border border-zinc-300" style={{ background: c }} />
                  {c}
                </span>
              ))}
            </div>
          ) : null,
        )}
        <p className="text-sm text-zinc-700">Fontes em uso: {identity.fontes.join(", ") || "não identificadas"}</p>
        <Field label="Desenho das letras do logo e das artes" labelClassName={labelClass}>
          <input
            className={inputClass}
            maxLength={400}
            placeholder="Ex.: grotesca condensada pesada; script fino"
            value={edits.desenhoMarca}
            onChange={(e) => changeEdits({ desenhoMarca: e.target.value })}
          />
        </Field>
      </section>

      <section aria-labelledby="h-promessas" className="space-y-3">
        <h2 id="h-promessas" className="text-base font-bold">Promessas comerciais</h2>
        {identity.promessas.length === 0 && <p className="text-sm text-zinc-600">Nenhuma promessa de frete, parcelas, Pix ou cupom encontrada.</p>}
        {identity.promessas.map((p) => (
          <div key={p.tipo} className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm">
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {PROMISE_LABEL[p.tipo]}
              <span className={`rounded-md px-2 py-0.5 text-xs ${SITUATION[p.situacao][1]}`}>{SITUATION[p.situacao][0]}</span>
            </p>
            <ul className="space-y-1 text-zinc-700">
              {p.ocorrencias.map((o) => (
                <li key={o.lugar + o.valor}>
                  <b>{o.valor}</b> ({o.lugar}): “{o.trecho}” <span className="break-all text-zinc-500">{shortSource(o.fonte)}</span>
                </li>
              ))}
            </ul>
            <Field label={`O que usar em ${PROMISE_LABEL[p.tipo]}`} labelClassName="mb-1 block text-xs font-semibold text-zinc-700">
              <input
                className={inputClass}
                maxLength={300}
                placeholder="Confirme com o lojista e escreva aqui"
                value={edits.decisoes[p.tipo] ?? ""}
                onChange={(e) => changeEdits({ decisoes: { ...edits.decisoes, [p.tipo]: e.target.value } })}
              />
            </Field>
          </div>
        ))}
      </section>

      <section aria-labelledby="h-fotos" className="space-y-3">
        <h2 id="h-fotos" className="text-base font-bold">Fotos</h2>
        <p className="text-sm text-zinc-600">A: campanha ou estúdio. B: boa luz, loja ou rua. C: selfie, bastidor, baixa resolução.</p>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {identity.fotos.map((f, i) => (
            <li key={f.url} className="space-y-1 rounded-xl border border-zinc-200 bg-white p-2">
              <img src={f.url} alt={f.alt || `Foto ${i + 1} da loja`} loading="lazy" referrerPolicy="no-referrer" className="aspect-square w-full rounded-lg bg-zinc-100 object-cover" />
              <select
                aria-label={`Classe da foto ${i + 1}`}
                className={inputClass}
                value={edits.fotos[f.url] ?? ""}
                onChange={(e) => changeEdits({ fotos: { ...edits.fotos, [f.url]: (e.target.value || null) as PhotoClass | null } })}
              >
                <option value="">Sem classe</option>
                <option value="A">A</option>
                <option value="B">B</option>
                <option value="C">C</option>
              </select>
              {f.motivo && <p className="text-xs text-zinc-600">{f.motivo}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="h-voz" className="space-y-3">
        <h2 id="h-voz" className="text-base font-bold">
          Voz da loja: {good} de {MIN_VOICE_PHRASES} frases
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field className="" label="Como a loja chama a cliente" labelClassName={labelClass}>
            <input className={inputClass} maxLength={200} value={voice.comoChamaCliente ?? ""} onChange={(e) => changeVoice({ ...voice, comoChamaCliente: e.target.value })} />
          </Field>
          <Field className="" label="Palavras que ela nunca usa (separe por vírgula)" labelClassName={labelClass}>
            <input
              className={inputClass}
              maxLength={300}
              defaultValue={(voice.palavrasQueNuncaUsa ?? []).join(", ")}
              key={identity.capturadaEm}
              onChange={(e) => changeVoice({ ...voice, palavrasQueNuncaUsa: e.target.value.split(",").map((w) => w.trim()).filter(Boolean) })}
            />
          </Field>
        </div>
        <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
          {voice.frases.map((f) => (
            <li key={String(f.id)} className="flex items-start gap-3 p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p>{f.frase}</p>
                <p className="break-all text-xs text-zinc-500">{f.origem === "manual" ? `Manual: ${f.fonte}` : shortSource(f.fonte)}</p>
              </div>
              <button
                type="button"
                aria-label={`Remover frase: ${f.frase?.slice(0, 40)}`}
                className="rounded-lg p-2 text-zinc-500 hover:bg-rose-50 hover:text-rose-700"
                onClick={() => changeVoice({ ...voice, frases: voice.frases.filter((x) => x.id !== f.id) })}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
          {voice.frases.length === 0 && <li className="p-3 text-sm text-zinc-600">Nenhuma frase ainda. Escolha abaixo ou cole do Instagram.</li>}
        </ul>

        <details className="rounded-xl border border-zinc-200 bg-white p-3">
          <summary className="cursor-pointer text-sm font-semibold">Outras frases encontradas na loja ({unused.length})</summary>
          <ul className="mt-2 max-h-96 divide-y divide-zinc-100 overflow-y-auto">
            {unused.map((c) => (
              <li key={c.fonte + c.frase} className="flex items-start gap-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p>{c.frase}</p>
                  <p className="break-all text-xs text-zinc-500">{shortSource(c.fonte)}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Usar frase: ${c.frase.slice(0, 40)}`}
                  className="rounded-lg p-2 text-zinc-600 hover:bg-brand-50 hover:text-brand-700"
                  onClick={() => changeVoice({ ...voice, frases: [...voice.frases, { id: nextId(voice.frases), ...c, origem: "site" }] })}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </details>

        <fieldset className="space-y-3 rounded-xl border border-zinc-200 p-4">
          <legend className="px-1 text-sm font-semibold">Colar frases de fora do site</legend>
          <Field label="Frases, uma por linha, exatamente como estão escritas" labelClassName={labelClass}>
            <textarea rows={4} className={inputClass} value={manualText} onChange={(e) => setManualText(e.target.value)} />
          </Field>
          <Field label="De onde vieram" labelClassName={labelClass}>
            <input className={inputClass} placeholder="Ex.: Instagram 30/11, avaliações do Google" value={manualSource} onChange={(e) => setManualSource(e.target.value)} />
          </Field>
          {manualError && <p role="alert" className="text-sm text-rose-700">{manualError}</p>}
          <button type="button" className={secondaryButton} onClick={addManual}>Incluir frases</button>
        </fieldset>
      </section>

      {identity.problemas.length > 0 && (
        <section aria-labelledby="h-problemas" className="space-y-2">
          <h2 id="h-problemas" className="text-base font-bold">Problemas medidos na loja atual</h2>
          <ul className="ml-4 list-disc text-sm text-zinc-700">{identity.problemas.map((p) => <li key={p} className="break-words">{p}</li>)}</ul>
        </section>
      )}

      <CheckList check={view.checks.identidade} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || progress !== null} className={secondaryButton} onClick={() => void save(currentPatch())}>Salvar</button>
        <button type="button" disabled={busy || progress !== null} className={primaryButton} onClick={() => void save({ ...currentPatch(), approve: "identidade" })}>
          Aprovar e continuar
        </button>
      </div>
    </fieldset>
  );
}
