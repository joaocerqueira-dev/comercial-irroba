"use client";

import { useState, type CSSProperties } from "react";
import { Modal } from "@/components/ui/Modal";
import { FONT_OPTIONS } from "../fontOptions";
import { SelectField, type SelectOption } from "../fields/SelectField";
import { DECORATION_OPTIONS, SegmentedField, TEXT_ALIGN_OPTIONS, TRANSFORM_OPTIONS } from "../fields/SegmentedField";
import { ToggleField } from "../fields/ToggleField";
import type { ThemeTypography } from "@/lib/types/blueprint";

export interface FontDraft {
  headingFont: string;
  bodyFont: string;
  typography: ThemeTypography;
}

const TITLE_SIZES: readonly SelectOption<ThemeTypography["title"]["sizePx"]>[] = [14, 16, 18, 20, 22, 24, 32].map(
  (n) => ({ value: n as ThemeTypography["title"]["sizePx"], label: `${n}px` })
);
const TEXT_SIZES: readonly SelectOption<ThemeTypography["text"]["sizePx"]>[] = [12, 14, 16, 18].map((n) => ({
  value: n as ThemeTypography["text"]["sizePx"],
  label: `${n}px`,
}));

function fontOptions(current: string): SelectOption<string>[] {
  const list = FONT_OPTIONS.includes(current) ? FONT_OPTIONS : [current, ...FONT_OPTIONS];
  return list.map((f) => ({ value: f, label: f }));
}

/** Estilo de amostra de um grupo (Títulos ou Textos). */
export function sampleStyle(font: string, g: ThemeTypography["title"] | ThemeTypography["text"]): CSSProperties {
  return {
    fontFamily: `"${font}", system-ui, sans-serif`,
    fontSize: g.sizePx,
    textTransform: g.transform,
    textAlign: g.align,
    fontWeight: g.bold ? 700 : 400,
    fontStyle: g.italic ? "italic" : "normal",
    textDecoration: g.underline ? "underline" : "none",
  };
}

interface CustomFontModalProps {
  initial: FontDraft;
  onCancel: () => void;
  onConfirm: (draft: FontDraft) => void;
}

/** Modal "Personalizar fonte": grupos Títulos e Textos, com amostra; Confirmar marca o par "custom". */
export function CustomFontModal({ initial, onCancel, onConfirm }: CustomFontModalProps) {
  const [draft, setDraft] = useState<FontDraft>(initial);

  const group = (kind: "title" | "text") => {
    const g = draft.typography[kind];
    const fontKey = kind === "title" ? "headingFont" : "bodyFont";
    const set = (patch: Partial<typeof g>) =>
      setDraft((d) => ({ ...d, typography: { ...d.typography, [kind]: { ...d.typography[kind], ...patch } } }));
    const title = kind === "title" ? "Títulos" : "Textos";
    return (
      <fieldset className="space-y-2.5 rounded-xl border border-zinc-200 p-3">
        <legend className="px-1 font-heading text-xs font-bold text-irroba-ink">{title}</legend>
        <SelectField
          label={`Fonte dos ${title.toLowerCase()}`}
          value={draft[fontKey]}
          options={fontOptions(draft[fontKey])}
          onChange={(v) => setDraft((d) => ({ ...d, [fontKey]: v }))}
        />
        {kind === "title" ? (
          <SelectField
            label="Tamanho"
            value={draft.typography.title.sizePx}
            options={TITLE_SIZES}
            onChange={(v) => set({ sizePx: v } as Partial<typeof g>)}
          />
        ) : (
          <SelectField
            label="Tamanho"
            value={draft.typography.text.sizePx}
            options={TEXT_SIZES}
            onChange={(v) => set({ sizePx: v } as Partial<typeof g>)}
          />
        )}
        <SegmentedField label="Formato" value={g.transform} options={TRANSFORM_OPTIONS} onChange={(v) => set({ transform: v })} />
        <SegmentedField label="Alinhamento" value={g.align} options={TEXT_ALIGN_OPTIONS} onChange={(v) => set({ align: v })} />
        <div className="flex flex-wrap gap-4">
          <ToggleField label="Negrito" checked={g.bold} onChange={(v) => set({ bold: v })} />
          <ToggleField label="Itálico" checked={g.italic} onChange={(v) => set({ italic: v })} />
        </div>
        <SegmentedField
          label="Decoração"
          value={g.underline ? "underline" : "none"}
          options={DECORATION_OPTIONS}
          onChange={(v) => set({ underline: v === "underline" })}
        />
        <div className="rounded-lg bg-zinc-50 p-2.5 text-irroba-ink" aria-hidden="true">
          <div style={sampleStyle(draft[fontKey], g)}>
            {kind === "title" ? "Tipografia" : "Lorem ipsum dolor sit amet, consectetur adipiscing elit."}
          </div>
        </div>
      </fieldset>
    );
  };

  return (
    <Modal open onClose={onCancel} title="Personalizar fonte" className="!max-w-3xl">
      <div className="space-y-4 text-xs">
        <div>
          <h2 className="font-heading text-base font-bold text-irroba-ink">Personalizar fonte</h2>
          <p className="mt-0.5 text-zinc-500">Ajuste os dois grupos, confira as amostras, confirme e clique em Salvar.</p>
        </div>
        <div className="grid max-h-[65vh] grid-cols-1 gap-3 overflow-y-auto pr-1 md:grid-cols-2">
          {group("title")}
          {group("text")}
        </div>
        <div className="flex justify-end gap-2 border-t border-zinc-100 pt-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-zinc-200 px-3.5 py-2 font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm(draft)}
            className="rounded-xl bg-brand-600 px-3.5 py-2 font-heading font-semibold text-white hover:bg-brand-700"
          >
            Confirmar
          </button>
        </div>
      </div>
    </Modal>
  );
}
