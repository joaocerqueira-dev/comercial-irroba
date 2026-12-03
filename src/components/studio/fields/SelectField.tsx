"use client";

import { FieldShell, type FieldChromeProps } from "./FieldShell";

export interface SelectOption<T extends string | number> {
  value: T;
  label: string;
}

interface SelectFieldProps<T extends string | number> extends FieldChromeProps {
  label: string;
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (next: T) => void;
}

/** Lista suspensa. Aceita valores numéricos (ex.: tamanho da fonte). */
export function SelectField<T extends string | number>({ label, value, options, onChange, help, onUndo }: SelectFieldProps<T>) {
  const known = options.some((o) => o.value === value);
  return (
    <FieldShell label={label} help={help} onUndo={onUndo}>
      {({ id }) => (
        <select
          id={id}
          value={String(value)}
          onChange={(e) => {
            const picked = options.find((o) => String(o.value) === e.target.value);
            if (picked) onChange(picked.value);
          }}
          className="w-full rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
        >
          {!known && <option value={String(value)}>{String(value)}</option>}
          {options.map((o) => (
            <option key={String(o.value)} value={String(o.value)}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

/** Tamanhos de fonte do LIME para links, subcategorias, tarja e textos. */
export const FONT_SIZE_12_18_OPTIONS: readonly SelectOption<12 | 14 | 16 | 18>[] = [
  { value: 12, label: "12px" },
  { value: 14, label: "14px" },
  { value: 16, label: "16px" },
  { value: 18, label: "18px" },
];
