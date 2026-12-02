"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Field } from "@/components/ui/Field";
import type { CollectedField } from "@/lib/proposal/briefing";
import type { Briefing } from "@/lib/proposal/schemas";
import { CheckList } from "./CheckList";
import { HumanQuestions } from "./HumanQuestions";
import { inputClass, labelClass, primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

type TextKey =
  | CollectedField | "direcaoCorDetalhe" | "autorizaCondicoes" | "autorizaNavegacaoCategoria";

/** Coletados da loja pela IA; o usuário confere e corrige. */
const COLLECTED: Array<{ key: CollectedField; label: string; hint?: string }> = [
  { key: "modeloNegocio", label: "Modelo de negócio", hint: "Varejo ou atacado, preço visível ou não, ticket médio" },
  { key: "publico", label: "Público", hint: "Quem compra" },
  { key: "naoPodeMudar", label: "O que não pode mudar?", hint: 'Logo, cor, nome de linha, banners de campanha, apps. Se nada, escreva "nada"' },
];

const AUTHORIZATIONS: Array<{ key: TextKey; label: string }> = [
  { key: "autorizaCondicoes", label: "Faixa de condições (frete, parcelas, Pix)" },
  { key: "autorizaNavegacaoCategoria", label: "Navegação por categoria na home" },
];

interface Props {
  view: WorkflowView;
  busy: boolean;
  save: (patch: WorkflowPatch) => Promise<boolean>;
  onDirty: (dirty: boolean) => void;
}

/** Etapa 1: o que o usuário respondeu, o que a IA coletou (com a prova) e as decisões da proposta. */
export function BriefingStep({ view, busy, save, onDirty }: Props) {
  const [b, setB] = useState<Briefing>(view.briefing ?? { podeUsarRedes: true });
  const set = (patch: Partial<Briefing>) => {
    setB((prev) => {
      const suposicoes = patch.suposicoes ?? prev.suposicoes?.filter((k) => !(k in patch));
      return { ...prev, ...patch, suposicoes };
    });
    onDirty(true);
  };
  const guesses = new Set(b.suposicoes ?? []);
  const pedidos = b.pedidos ?? [];
  const toggleGuess = (key: string) => {
    const next = new Set(guesses);
    if (!next.delete(key)) next.add(key);
    set({ suposicoes: [...next] });
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void save({ briefing: b });
      }}
    >
      <h2 className="text-base font-bold">O que você respondeu</h2>
      <HumanQuestions
        value={{ sentirEm5s: b.sentirEm5s ?? "", problemaReal: b.problemaReal ?? "", lojasAdmiradas: b.lojasAdmiradas ?? "" }}
        onChange={set}
        inputClassName={inputClass}
        labelClassName={labelClass}
      />

      <h2 className="text-base font-bold">Coletado na loja</h2>
      {COLLECTED.map((q) => {
        const found = b.coletado?.[q.key];
        return (
          <div key={q.key}>
            <Field label={q.label} labelClassName={labelClass}>
              <textarea
                rows={2}
                maxLength={2000}
                className={inputClass}
                placeholder={q.hint}
                value={b[q.key] ?? ""}
                onChange={(e) => set({ [q.key]: e.target.value })}
              />
            </Field>
            {found && found.valor === b[q.key] && (
              <details className="mt-1 text-xs text-zinc-600">
                <summary className="cursor-pointer">
                  {found.evidencias.length ? `De onde a IA tirou (${found.evidencias.length})` : "A IA não achou prova na loja: confirme"}
                </summary>
                <ul className="ml-4 list-disc">
                  {found.evidencias.map((e) => (
                    <li key={e.trecho} className="break-words">“{e.trecho}” <span className="break-all">{e.fonte}</span></li>
                  ))}
                </ul>
              </details>
            )}
            <label className="mt-1 inline-flex items-center gap-2 text-xs text-zinc-600">
              <input type="checkbox" checked={guesses.has(q.key)} onChange={() => toggleGuess(q.key)} />
              É suposição: {q.label.toLowerCase().replace(/\?$/, "")}
            </label>
          </div>
        );
      })}

      <h2 className="text-base font-bold">Decisões da proposta</h2>
      <p className="text-sm text-zinc-600">Vêm preenchidas com o padrão. Mude se o lojista pediu outra coisa.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field className="" label="Direção de cor" labelClassName={labelClass}>
          <select
            className={inputClass}
            value={b.direcaoCor ?? ""}
            onChange={(e) => set({ direcaoCor: (e.target.value || undefined) as Briefing["direcaoCor"] })}
          >
            <option value="">Escolha</option>
            <option value="manter">Manter a paleta atual (recomendado)</option>
            <option value="mais-clara">Mais clara</option>
            <option value="mais-escura">Mais escura</option>
            <option value="ajuste">Ajuste</option>
          </select>
        </Field>
        <Field className="" label="Imagens" labelClassName={labelClass}>
          <select
            className={inputClass}
            value={b.imagens ?? ""}
            onChange={(e) => set({ imagens: (e.target.value || undefined) as Briefing["imagens"] })}
          >
            <option value="">Escolha</option>
            <option value="atuais">Reaproveitar as artes atuais</option>
            <option value="novas">Criar novas (só os prompts)</option>
          </select>
        </Field>
        <Field className="" label="Versões" labelClassName={labelClass}>
          <select
            className={inputClass}
            value={b.versoes ?? ""}
            onChange={(e) => set({ versoes: (e.target.value || undefined) as Briefing["versoes"] })}
          >
            <option value="">Escolha</option>
            <option value="uma">Uma (só Lime puro)</option>
            <option value="duas">Duas (Lime puro e com Conteúdo HTML)</option>
            <option value="so-rica">Só a mais rica</option>
          </select>
        </Field>
      </div>
      {b.direcaoCor === "ajuste" && (
        <Field label="Qual ajuste de cor?" labelClassName={labelClass}>
          <input className={inputClass} maxLength={500} value={b.direcaoCorDetalhe ?? ""} onChange={(e) => set({ direcaoCorDetalhe: e.target.value })} />
        </Field>
      )}

      <fieldset className="rounded-xl border border-zinc-200 p-4">
        <legend className="px-1 text-sm font-semibold text-zinc-800">Blocos que só entram com pedido do cliente</legend>
        <p className="mb-3 text-sm text-zinc-600">
          Copie a frase do cliente que pede o bloco. Sem frase, o bloco fica de fora da proposta.
        </p>
        <div className="space-y-3">
          <div className="space-y-2">
            <p className={labelClass}>Pedidos do cliente</p>
            <p className="text-xs text-zinc-600">
              Uma frase por pedido, com as palavras do cliente (ex.: &quot;quero mostrar as parcelas na home&quot;). A IA nunca escreve aqui; o plano só aponta para estes pedidos.
            </p>
            {pedidos.map((p, i) => (
              <div key={i} className="flex gap-2">
                <input
                  aria-label={`Pedido ${i + 1}`}
                  className={inputClass}
                  maxLength={500}
                  value={p}
                  onChange={(e) => set({ pedidos: pedidos.map((x, j) => (j === i ? e.target.value : x)) })}
                />
                <button type="button" aria-label={`Remover pedido ${i + 1}`} className={secondaryButton} onClick={() => set({ pedidos: pedidos.filter((_, j) => j !== i) })}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            {pedidos.length < 20 && (
              <button type="button" className={secondaryButton} onClick={() => set({ pedidos: [...pedidos, ""] })}>
                <Plus className="h-4 w-4" /> Adicionar pedido
              </button>
            )}
          </div>
          {AUTHORIZATIONS.map((a) => (
            <Field key={a.key} className="" label={a.label} labelClassName={labelClass}>
              <input className={inputClass} maxLength={500} value={b[a.key] ?? ""} onChange={(e) => set({ [a.key]: e.target.value })} />
            </Field>
          ))}
        </div>
      </fieldset>

      <label className="flex items-center gap-2 text-sm text-zinc-800">
        <input type="checkbox" checked={b.podeUsarRedes !== false} onChange={(e) => set({ podeUsarRedes: e.target.checked })} />
        Pode usar Instagram e redes da loja como fonte
      </label>

      <CheckList check={view.checks.briefing} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={secondaryButton}>Salvar</button>
        <button type="button" disabled={busy} className={primaryButton} onClick={() => void save({ briefing: b, approve: "briefing" })}>
          Aprovar e continuar
        </button>
      </div>
    </form>
  );
}
