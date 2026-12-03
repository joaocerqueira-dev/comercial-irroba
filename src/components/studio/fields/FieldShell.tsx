"use client";

import { useId, useState, type ReactNode } from "react";
import { Info } from "lucide-react";

/** Extras de todo campo do editor de tema: "desfazer" e o (i) "Como configurar". */
export interface FieldChromeProps {
  /** Texto do (i) "Como configurar". Sem ele, o ícone não aparece. */
  help?: string;
  /** Volta o campo ao último valor salvo. Sem ele (valor igual ao salvo), "desfazer" não aparece. */
  onUndo?: () => void;
}

/** Botão (i) "Como configurar": abre/fecha o texto de ajuda do campo. */
export function HelpButton({
  label,
  open,
  controls,
  onToggle,
}: {
  label: string;
  open: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`Como configurar: ${label}`}
      title="Como configurar"
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 ${
        open ? "text-brand-600" : "text-zinc-400 hover:text-zinc-700"
      }`}
    >
      <Info className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}

/** Texto "Como configurar" (fica no DOM, escondido, para o aria-controls apontar para ele). */
export function HelpText({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  return (
    <p id={id} hidden={!open} className="rounded-lg bg-zinc-50 px-2.5 py-2 text-[11px] leading-snug text-zinc-600">
      <strong className="block font-semibold text-zinc-800">Como configurar</strong>
      {children}
    </p>
  );
}

/** Link "desfazer" à direita do rótulo (modelo Irroba). */
export function UndoButton({ label, onUndo }: { label: string; onUndo: () => void }) {
  return (
    <button
      type="button"
      onClick={onUndo}
      aria-label={`Desfazer ${label}`}
      title="Voltar ao valor salvo"
      className="shrink-0 rounded text-[11px] font-semibold text-brand-600 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
    >
      desfazer
    </button>
  );
}

/** Estado do (i) de um campo. */
export function useFieldHelp() {
  const helpId = useId();
  const [helpOpen, setHelpOpen] = useState(false);
  return { helpId, helpOpen, toggleHelp: () => setHelpOpen((v) => !v) };
}

interface FieldShellProps extends FieldChromeProps {
  label: string;
  /** true: o rótulo é um <label htmlFor> do controle; false: um <span id> para aria-labelledby. */
  labelFor?: boolean;
  /** Algo a mais na linha do rótulo (ex.: selo de contraste). */
  extra?: ReactNode;
  children: (ids: { id: string; labelId: string }) => ReactNode;
}

/** Linha padrão dos campos: rótulo + (i) à esquerda, "desfazer" à direita, ajuda e controle abaixo. */
export function FieldShell({ label, labelFor = true, help, onUndo, extra, children }: FieldShellProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const { helpId, helpOpen, toggleHelp } = useFieldHelp();
  return (
    <div className="space-y-1">
      <div className="flex min-h-[18px] items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1">
          {labelFor ? (
            <label id={labelId} htmlFor={id} className="text-xs font-medium text-zinc-700">
              {label}
            </label>
          ) : (
            <span id={labelId} className="text-xs font-medium text-zinc-700">
              {label}
            </span>
          )}
          {help && <HelpButton label={label} open={helpOpen} controls={helpId} onToggle={toggleHelp} />}
        </div>
        <div className="flex items-center gap-1.5">
          {extra}
          {onUndo && <UndoButton label={label} onUndo={onUndo} />}
        </div>
      </div>
      {help && (
        <HelpText id={helpId} open={helpOpen}>
          {help}
        </HelpText>
      )}
      {children({ id, labelId })}
    </div>
  );
}
