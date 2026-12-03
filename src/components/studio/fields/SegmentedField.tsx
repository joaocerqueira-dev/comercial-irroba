"use client";

import type { ReactNode } from "react";
import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { FieldShell, type FieldChromeProps } from "./FieldShell";

export interface SegmentedOption<T extends string | number | boolean> {
  value: T;
  /** Nome acessível da opção (também vira o title). */
  label: string;
  /** Conteúdo visual (ícone ou sigla). Sem ele, mostra o label. */
  content?: ReactNode;
}

interface SegmentedFieldProps<T extends string | number | boolean> extends FieldChromeProps {
  label: string;
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (next: T) => void;
}

/** Botões lado a lado (um só ativo), como os seletores —/U, —/AG/ag/Ag e alinhamento do LIME. */
export function SegmentedField<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
  help,
  onUndo,
}: SegmentedFieldProps<T>) {
  return (
    <FieldShell label={label} labelFor={false} help={help} onUndo={onUndo}>
      {({ labelId }) => (
        <div role="group" aria-labelledby={labelId} className="flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
          {options.map((o) => {
            const active = o.value === value;
            return (
              <button
                key={String(o.value)}
                type="button"
                aria-pressed={active}
                aria-label={o.label}
                title={o.label}
                onClick={() => onChange(o.value)}
                className={`flex min-h-[28px] flex-1 items-center justify-center rounded-md px-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
                  active ? "bg-white text-brand-700 shadow-sm ring-1 ring-brand-200" : "text-zinc-500 hover:text-irroba-ink"
                }`}
              >
                {o.content ?? o.label}
              </button>
            );
          })}
        </div>
      )}
    </FieldShell>
  );
}

type Decoration = "none" | "underline";
type TextTransform = "none" | "uppercase" | "lowercase" | "capitalize";
type FlexAlign = "flex-start" | "center" | "flex-end";
type TextAlign = "left" | "center" | "right";

export const DECORATION_OPTIONS: readonly SegmentedOption<Decoration>[] = [
  { value: "none", label: "Sem decoração", content: "—" },
  { value: "underline", label: "Sublinhado", content: <span className="underline">U</span> },
];

export const TRANSFORM_OPTIONS: readonly SegmentedOption<TextTransform>[] = [
  { value: "none", label: "Como digitado", content: "—" },
  { value: "uppercase", label: "Maiúsculas", content: "AG" },
  { value: "lowercase", label: "Minúsculas", content: "ag" },
  { value: "capitalize", label: "Primeira letra maiúscula", content: "Ag" },
];

export const FLEX_ALIGN_OPTIONS: readonly SegmentedOption<FlexAlign>[] = [
  { value: "flex-start", label: "Alinhar à esquerda", content: <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: "center", label: "Centralizar", content: <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: "flex-end", label: "Alinhar à direita", content: <AlignRight className="h-3.5 w-3.5" aria-hidden="true" /> },
];

export const TEXT_ALIGN_OPTIONS: readonly SegmentedOption<TextAlign>[] = [
  { value: "left", label: "Alinhar à esquerda", content: <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: "center", label: "Centralizar", content: <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: "right", label: "Alinhar à direita", content: <AlignRight className="h-3.5 w-3.5" aria-hidden="true" /> },
];

/** Rádio Não/Sim do LIME. */
export const YES_NO_OPTIONS: readonly SegmentedOption<boolean>[] = [
  { value: false, label: "Não" },
  { value: true, label: "Sim" },
];
