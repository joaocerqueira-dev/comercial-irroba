"use client";

import { useState } from "react";
import { Field } from "@/components/ui/Field";
import type { Briefing } from "@/lib/proposal/schemas";
import { CheckList } from "./CheckList";
import { inputClass, labelClass, primaryButton, secondaryButton, type WorkflowPatch, type WorkflowView } from "./types";

type TextKey =
  | "modeloNegocio" | "publico" | "sentirEm5s" | "naoPodeMudar" | "direcaoCorDetalhe"
  | "problemaReal" | "autorizaCondicoes" | "autorizaNavegacaoCategoria" | "lojasAdmiradas";

const QUESTIONS: Array<{ key: TextKey; label: string; hint?: string; optional?: boolean }> = [
  { key: "modeloNegocio", label: "Modelo de negócio", hint: "Varejo ou atacado, preço visível ou não, ticket médio" },
  { key: "publico", label: "Público", hint: "Quem compra" },
  { key: "sentirEm5s", label: "O que a cliente precisa sentir ou entender em 5 segundos?" },
  { key: "naoPodeMudar", label: "O que não pode mudar?", hint: 'Logo, cor, nome de linha, banners de campanha, apps. Se nada, escreva "nada"' },
  { key: "problemaReal", label: "Qual é o problema real da loja?", hint: "O que a cliente erra? O que ela pergunta no WhatsApp?" },
  { key: "lojasAdmiradas", label: "Lojas que o cliente admira", hint: 'Ou "nenhuma"', optional: true },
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

/** Etapa 1: perguntas do passo 0 da skill. Sem IA. */
export function BriefingStep({ view, busy, save, onDirty }: Props) {
  const [b, setB] = useState<Briefing>(view.briefing ?? { podeUsarRedes: true });
  const set = (patch: Partial<Briefing>) => {
    setB((prev) => ({ ...prev, ...patch }));
    onDirty(true);
  };
  const guesses = new Set(b.suposicoes ?? []);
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
      {QUESTIONS.map((q) => (
        <div key={q.key}>
          <Field label={`${q.label}${q.optional ? " (opcional)" : ""}`} labelClassName={labelClass}>
            <textarea
              rows={2}
              maxLength={2000}
              className={inputClass}
              placeholder={q.hint}
              value={b[q.key] ?? ""}
              onChange={(e) => set({ [q.key]: e.target.value })}
            />
          </Field>
          <label className="mt-1 inline-flex items-center gap-2 text-xs text-zinc-600">
            <input type="checkbox" checked={guesses.has(q.key)} onChange={() => toggleGuess(q.key)} />
            É suposição minha: {q.label.toLowerCase().replace(/\?$/, "")}
          </label>
        </div>
      ))}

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
