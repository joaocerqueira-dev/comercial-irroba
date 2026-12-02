"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/Field";
import { MECHANISMS, PLAN_BLOCK_TYPES, withBlockType } from "@/lib/proposal/mechanisms";
import type { PlanBlockDraft, PlanDraft, PlanOption } from "@/lib/proposal/plan-draft";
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

// Os vazios ficam aqui: plan-draft.ts usa node:crypto e não entra no navegador
const emptyBlock = (): PlanBlockDraft => ({
  id: "", tipo: "html", mecanismo: "", parecido_com: "", forma: "", duvida: "", evidencia: "", referencia: "",
  titulo: "", origem_titulo: "", so_desta_loja: "", pede_autorizacao: "",
});
const emptyDraft = (): PlanDraft => ({
  ideia_central: "", evidencia_ideia: [], o_que_do_esqueleto: "", autorizado_mais_blocos: "",
  tema: { fundo: "", texto: "", primaria: "", secundaria: "", botao: "", fonteTitulo: "", fonteTexto: "", motivoFonte: "" },
  blocos: [],
});

const TYPE_LABELS: Record<(typeof PLAN_BLOCK_TYPES)[number], string> = {
  html: "Conteúdo HTML (bloco feito para a loja)",
  lista: "Lista de produtos",
  banner: "Banner",
  beneficios: "Faixa de benefícios",
  newsletter: "Newsletter",
};

const COLOR_ROLES: Array<[keyof PlanDraft["tema"], string]> = [
  ["fundo", "Fundo"],
  ["texto", "Texto"],
  ["primaria", "Cor principal"],
  ["secundaria", "Cor de apoio"],
  ["botao", "Botão"],
];

const short = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

interface OptionSelectProps {
  /** Vem do Field (rótulo ligado ao controle). */
  id?: string;
  "aria-label"?: string;
  value: string;
  options: ReadonlyArray<{ label: string; items: PlanOption[] }>;
  empty: string;
  onChange: (v: string) => void;
}

function OptionSelect({ id, "aria-label": ariaLabel, value, options, empty, onChange }: OptionSelectProps) {
  const known = options.some((g) => g.items.some((o) => o.id === value));
  return (
    <select id={id} aria-label={ariaLabel} className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {value && !known && <option value={value}>{value} (não existe mais)</option>}
      {options.map((g) =>
        g.items.length ? (
          <optgroup key={g.label} label={g.label}>
            {g.items.map((o) => (
              <option key={o.id} value={o.id}>{o.id}: {short(o.texto)}</option>
            ))}
          </optgroup>
        ) : null,
      )}
    </select>
  );
}

/** Etapa 4: ideia central, esqueleto, tema e blocos da home, gerados pela IA e editáveis. */
export function PlanStep({ previewId, view, busy, hasTextAi, save, onUpdated, onDirty }: Props) {
  const ids = view.planIds;
  const [draft, setDraft] = useState<PlanDraft>(view.planDraft ?? emptyDraft());
  const [progress, setProgress] = useState<StreamProgress | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  const [error, setError] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const change = (next: PlanDraft) => {
    setDraft(next);
    onDirty(true);
  };
  const setBlock = (i: number, patch: Partial<PlanBlockDraft>) => change({ ...draft, blocos: draft.blocos.map((b, j) => (j === i ? { ...b, ...patch } : b)) });
  const move = (i: number, to: number) => {
    const blocos = [...draft.blocos];
    [blocos[i], blocos[to]] = [blocos[to], blocos[i]];
    change({ ...draft, blocos });
  };

  const evidenceOptions = [
    { label: "Fatos da loja", items: ids.fatos },
    { label: "Frases da loja", items: ids.voz },
    { label: "Fotos", items: ids.fotos },
  ];
  const titleOptions = [
    { label: "Frases da loja", items: ids.voz },
    { label: "Fatos da loja", items: ids.fatos },
  ];
  const refOptions = [
    { label: "Sites", items: ids.referencias.filter((r) => r.grupo === "site") },
    { label: "Mecanismos das referências", items: ids.referencias.filter((r) => r.grupo === "mecanismo") },
  ];
  const requestOptions = [{ label: "Pedidos do cliente (briefing)", items: ids.pedidos }];
  const skeleton = view.references?.escolha?.esqueleto;
  const skeletonName = ids.referencias.find((r) => r.id === skeleton)?.texto;
  const htmlCount = draft.blocos.filter((b) => b.tipo === "html").length;

  const generate = async () => {
    if (view.plan && !window.confirm("Gerar de novo troca o plano atual, inclusive o que você editou. Continuar?")) return;
    setError("");
    setNotices([]);
    setProgress({ message: "Começando...", progress: 1 });
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const next = await runStream(`/api/previews/${previewId}/workflow/plan`, {}, {
        signal: controller.signal,
        onProgress: setProgress,
        onWarning: (m) => setNotices((prev) => [...prev, m]),
      });
      setDraft(next.planDraft ?? emptyDraft());
      onUpdated(next);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Não foi possível gerar o plano.");
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  };

  return (
    <fieldset disabled={progress !== null} className="min-w-0 space-y-6">
      <div className="space-y-3">
        <p className="max-w-prose text-sm text-zinc-700">
          O plano diz qual é a ideia da home e quais blocos entram, em que ordem. Tudo aponta para algo real da loja: uma frase, um fato, uma foto ou uma cor medida.
        </p>
        {hasTextAi ? (
          <button type="button" disabled={busy} className={view.plan ? secondaryButton : primaryButton} onClick={() => void generate()}>
            {progress ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {view.plan ? "Gerar de novo" : "Gerar plano"}
          </button>
        ) : (
          <p className="text-sm text-zinc-700">Cadastre sua chave em Minha IA para gerar o plano. Você também pode montar o plano abaixo.</p>
        )}
        {progress && <ProgressBar value={progress} />}
        <Notices items={notices} />
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-bold">Ideia central</h2>
        <Field label="O que só esta loja tem (uma frase)" labelClassName={labelClass}>
          <textarea rows={2} maxLength={400} className={inputClass} value={draft.ideia_central} onChange={(e) => change({ ...draft, ideia_central: e.target.value })} />
        </Field>
        <div className="space-y-2">
          <p className={labelClass}>Provas na loja (pelo menos 2)</p>
          {draft.evidencia_ideia.map((ev, i) => (
            <div key={i} className="flex gap-2">
              <OptionSelect
                aria-label={`Prova ${i + 1}`}
                value={ev}
                options={evidenceOptions}
                empty="Escolha"
                onChange={(v) => change({ ...draft, evidencia_ideia: draft.evidencia_ideia.map((x, j) => (j === i ? v : x)) })}
              />
              <button type="button" aria-label="Remover prova" className={secondaryButton} onClick={() => change({ ...draft, evidencia_ideia: draft.evidencia_ideia.filter((_, j) => j !== i) })}>
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {draft.evidencia_ideia.length < 6 && (
            <button type="button" className={secondaryButton} onClick={() => change({ ...draft, evidencia_ideia: [...draft.evidencia_ideia, ""] })}>
              <Plus className="h-4 w-4" /> Adicionar prova
            </button>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold">Esqueleto</h2>
        <p className="text-sm text-zinc-700">
          Vem da referência escolhida na etapa anterior: <b>{skeleton ? `${skeleton}${skeletonName ? ` (${skeletonName})` : ""}` : "nenhuma"}</b>. Para trocar, volte em Referências.
        </p>
        <Field label="O que vem do esqueleto para esta loja" labelClassName={labelClass}>
          <textarea rows={2} maxLength={400} className={inputClass} value={draft.o_que_do_esqueleto} onChange={(e) => change({ ...draft, o_que_do_esqueleto: e.target.value })} />
        </Field>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold">Tema</h2>
        <p className="text-sm text-zinc-600">Só entram cores medidas na loja. Se o texto não tiver contraste com o fundo, o sistema troca por uma cor legível.</p>
        {COLOR_ROLES.map(([role, label]) => (
          <fieldset key={role}>
            <legend className="text-sm font-semibold text-zinc-800">{label}</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              <label className="flex items-center gap-1 text-xs text-zinc-700">
                <input type="radio" name={`cor-${role}`} checked={!draft.tema[role]} onChange={() => change({ ...draft, tema: { ...draft.tema, [role]: "" } })} />
                Nenhuma
              </label>
              {ids.cores.map((c) => (
                <label key={c.id} className="flex items-center gap-1 text-xs text-zinc-700">
                  <input type="radio" name={`cor-${role}`} checked={draft.tema[role] === c.id} onChange={() => change({ ...draft, tema: { ...draft.tema, [role]: c.id } })} />
                  <span aria-hidden className="inline-block h-5 w-5 rounded border border-zinc-300" style={{ background: c.texto }} />
                  {c.texto} ({c.detalhe})
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {view.plan?.tema?.texto && (
          <p className="text-xs text-zinc-600">Texto gravado: {view.plan.tema.texto}</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fonte do título" labelClassName={labelClass}>
            <input className={inputClass} maxLength={80} value={draft.tema.fonteTitulo} onChange={(e) => change({ ...draft, tema: { ...draft.tema, fonteTitulo: e.target.value } })} />
          </Field>
          <Field label="Fonte do texto" labelClassName={labelClass}>
            <input className={inputClass} maxLength={80} value={draft.tema.fonteTexto} onChange={(e) => change({ ...draft, tema: { ...draft.tema, fonteTexto: e.target.value } })} />
          </Field>
        </div>
        {view.identity?.fontes.length ? <p className="text-xs text-zinc-600">Fontes usadas na loja: {view.identity.fontes.join(", ")}</p> : null}
        <Field label="Por que esta fonte (de onde ela vem na marca)" labelClassName={labelClass}>
          <input className={inputClass} maxLength={300} value={draft.tema.motivoFonte} onChange={(e) => change({ ...draft, tema: { ...draft.tema, motivoFonte: e.target.value } })} />
        </Field>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-bold">Blocos da home, na ordem</h2>
        <p className="text-sm text-zinc-600">O primeiro bloco é a abertura: um bloco HTML ou um banner. No máximo 3 blocos HTML.</p>
        <ol className="space-y-4">
          {draft.blocos.map((b, i) => {
            const html = b.tipo === "html";
            const mechanismKnown = !b.mecanismo || b.mecanismo in MECHANISMS;
            return (
              <li key={i} className="space-y-3 rounded-xl border border-zinc-200 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-bold">{i === 0 ? "1. Abertura" : `${i + 1}. Bloco`}</h3>
                  <div className="ml-auto flex gap-1">
                    <button type="button" aria-label="Subir bloco" disabled={i === 0} className={secondaryButton} onClick={() => move(i, i - 1)}>
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label="Descer bloco" disabled={i === draft.blocos.length - 1} className={secondaryButton} onClick={() => move(i, i + 1)}>
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label="Remover bloco" className={secondaryButton} onClick={() => change({ ...draft, blocos: draft.blocos.filter((_, j) => j !== i) })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Tipo" labelClassName={labelClass}>
                    <select className={inputClass} value={b.tipo} onChange={(e) => change({ ...draft, blocos: draft.blocos.map((x, j) => (j === i ? withBlockType(x, e.target.value) : x)) })}>
                      {!(PLAN_BLOCK_TYPES as readonly string[]).includes(b.tipo) && <option value={b.tipo}>{b.tipo || "Escolha"}</option>}
                      {PLAN_BLOCK_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                    </select>
                  </Field>
                  {html && (
                    <Field label="Mecanismo" labelClassName={labelClass}>
                      <select className={inputClass} value={b.mecanismo} onChange={(e) => setBlock(i, { mecanismo: e.target.value })}>
                        <option value="">Escolha</option>
                        {!mechanismKnown && <option value={b.mecanismo}>{short(b.mecanismo, 60)}</option>}
                        {Object.entries(MECHANISMS).map(([m, d]) => <option key={m} value={m}>{m}: {d}</option>)}
                      </select>
                    </Field>
                  )}
                  {html && (
                    <Field label="Referência que inspira" labelClassName={labelClass}>
                      <OptionSelect value={b.referencia} options={refOptions} empty="Nenhuma" onChange={(v) => setBlock(i, { referencia: v })} />
                    </Field>
                  )}
                  <Field label="Prova na loja" labelClassName={labelClass}>
                    <OptionSelect value={b.evidencia} options={evidenceOptions} empty="Nenhuma" onChange={(v) => setBlock(i, { evidencia: v })} />
                  </Field>
                </div>
                {html && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Forma (o desenho, em poucas palavras)" labelClassName={labelClass}>
                      <input className={inputClass} maxLength={200} value={b.forma} onChange={(e) => setBlock(i, { forma: e.target.value })} />
                    </Field>
                    <Field label="Dúvida da cliente que o bloco resolve" labelClassName={labelClass}>
                      <input className={inputClass} maxLength={300} value={b.duvida} onChange={(e) => setBlock(i, { duvida: e.target.value })} />
                    </Field>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Título" labelClassName={labelClass}>
                    <input className={inputClass} maxLength={200} value={b.titulo} onChange={(e) => setBlock(i, { titulo: e.target.value })} />
                  </Field>
                  <Field label="De onde vem o título" labelClassName={labelClass}>
                    <OptionSelect
                      value={b.origem_titulo}
                      options={[{ label: "Sem título", items: [{ id: "sem-titulo", texto: "o bloco não tem título" }] }, ...titleOptions]}
                      empty="Escolha"
                      onChange={(v) => setBlock(i, { origem_titulo: v })}
                    />
                  </Field>
                </div>
                {html && (
                  <Field label="Por que só serve nesta loja (com outro logo, não faria sentido)" labelClassName={labelClass}>
                    <input className={inputClass} maxLength={300} value={b.so_desta_loja} onChange={(e) => setBlock(i, { so_desta_loja: e.target.value })} />
                  </Field>
                )}
                <Field label="Pedido do cliente que autoriza (só para blocos que não entram por padrão)" labelClassName={labelClass}>
                  <OptionSelect value={b.pede_autorizacao} options={requestOptions} empty="Nenhum" onChange={(v) => setBlock(i, { pede_autorizacao: v })} />
                </Field>
              </li>
            );
          })}
        </ol>
        <button type="button" className={secondaryButton} onClick={() => change({ ...draft, blocos: [...draft.blocos, emptyBlock()] })}>
          <Plus className="h-4 w-4" /> Adicionar bloco
        </button>
        {!ids.pedidos.length && (
          <p className="text-xs text-zinc-600">Nenhum pedido do cliente no briefing. Para autorizar um bloco, escreva o pedido na etapa Briefing.</p>
        )}
        {htmlCount > 3 && (
          <Field label="Pedido do cliente que autoriza mais de 3 blocos HTML" labelClassName={labelClass}>
            <OptionSelect value={draft.autorizado_mais_blocos} options={requestOptions} empty="Nenhum" onChange={(v) => change({ ...draft, autorizado_mais_blocos: v })} />
          </Field>
        )}
      </section>

      <CheckList check={view.checks.plano} />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={secondaryButton} onClick={() => void save({ plano: draft })}>Salvar</button>
        <button type="button" disabled={busy} className={primaryButton} onClick={() => void save({ plano: draft, approve: "plano" })}>
          Aprovar plano
        </button>
      </div>
    </fieldset>
  );
}
