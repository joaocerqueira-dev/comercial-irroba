"use client";

import { FieldShell, type FieldChromeProps } from "./FieldShell";

interface RangeFieldProps extends FieldChromeProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  /** Texto mostrado ao lado do controle (ex.: "80%" ou "20px"). */
  format?: (value: number) => string;
}

/** Controle deslizante com o valor atual à direita. */
export function RangeField({ label, value, min, max, step = 1, onChange, format, help, onUndo }: RangeFieldProps) {
  const shown = format ? format(value) : String(value);
  return (
    <FieldShell label={label} help={help} onUndo={onUndo}>
      {({ id }) => (
        <div className="flex items-center gap-2">
          <input
            id={id}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            aria-valuetext={shown}
            onChange={(e) => onChange(Number(e.target.value))}
            className="min-w-0 flex-1 accent-brand-500"
          />
          <output htmlFor={id} className="w-12 shrink-0 text-right font-mono text-[11px] font-semibold text-zinc-800">
            {shown}
          </output>
        </div>
      )}
    </FieldShell>
  );
}

/** 0..1 em porcentagem. */
export const formatPercent = (v: number) => `${Math.round(v * 100)}%`;
export const formatPx = (v: number) => `${v}px`;
