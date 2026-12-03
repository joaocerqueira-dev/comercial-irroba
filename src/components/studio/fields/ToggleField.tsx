"use client";

import { useId } from "react";
import { HelpButton, HelpText, UndoButton, useFieldHelp, type FieldChromeProps } from "./FieldShell";

interface ToggleFieldProps extends FieldChromeProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  /** Frase curta abaixo do rótulo (sempre visível). */
  description?: string;
}

/** Caixa de seleção em formato de chave (Negrito, Itálico, botão com contorno...). */
export function ToggleField({ label, checked, onChange, description, help, onUndo }: ToggleFieldProps) {
  const id = useId();
  const { helpId, helpOpen, toggleHelp } = useFieldHelp();
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <input
            id={id}
            type="checkbox"
            role="switch"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="peer sr-only"
          />
          <label
            htmlFor={id}
            className="flex cursor-pointer items-center gap-2 rounded-full text-xs font-medium text-zinc-700 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/40"
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-4 w-7 shrink-0 rounded-full transition ${checked ? "bg-brand-500" : "bg-zinc-300"}`}
            >
              <span
                className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-all ${checked ? "left-3.5" : "left-0.5"}`}
              />
            </span>
            {label}
          </label>
          {help && <HelpButton label={label} open={helpOpen} controls={helpId} onToggle={toggleHelp} />}
        </div>
        {onUndo && <UndoButton label={label} onUndo={onUndo} />}
      </div>
      {description && <p className="pl-9 text-[11px] text-zinc-500">{description}</p>}
      {help && (
        <HelpText id={helpId} open={helpOpen}>
          {help}
        </HelpText>
      )}
    </div>
  );
}
