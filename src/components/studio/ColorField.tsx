"use client";

import { ContrastBadge } from "@/components/ui/ContrastBadge";
import { PALETTE } from "@/lib/layout-patterns/palette";
import { FieldShell, type FieldChromeProps } from "./fields/FieldShell";

export function ColorField({
  label,
  value,
  onChange,
  contrastWith,
  help,
  onUndo,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  /** Cor de fundo para exibir o selo de contraste WCAG */
  contrastWith?: string;
  /** Texto do campo vazio (ex.: cor opcional). */
  placeholder?: string;
} & FieldChromeProps) {
  const safeHex = /^#[0-9a-fA-F]{6}$/.test(value) ? value : PALETTE.ink;
  return (
    <FieldShell
      label={label}
      help={help}
      onUndo={onUndo}
      extra={contrastWith ? <ContrastBadge fg={value} bg={contrastWith} /> : undefined}
    >
      {({ id }) => (
        <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white p-1 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/15">
          <input
            type="color"
            value={safeHex}
            aria-label={`${label} (seletor)`}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            className="h-6 w-7 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
          />
          <input
            id={id}
            type="text"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            className="w-full min-w-0 font-mono text-xs text-zinc-800 outline-none"
          />
        </div>
      )}
    </FieldShell>
  );
}
