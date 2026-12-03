"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { ColorField } from "../ColorField";
import type { LimePaletteColors } from "@/lib/layout-patterns/lime-presets";

/** As 8 cores da paleta, na ordem e com os títulos das amostras do LIME. */
export const PALETTE_COLOR_FIELDS: readonly { key: keyof LimePaletteColors; label: string; contrastWith?: keyof LimePaletteColors }[] = [
  { key: "primaryBackground", label: "Cor primária" },
  { key: "primaryForeground", label: "Texto sobre a cor primária", contrastWith: "primaryBackground" },
  { key: "secondaryBackground", label: "Cor secundária" },
  { key: "secondaryForeground", label: "Texto sobre a cor secundária", contrastWith: "secondaryBackground" },
  { key: "neutralBackground", label: "Cor neutra" },
  { key: "neutralForeground", label: "Texto sobre a cor neutra", contrastWith: "neutralBackground" },
  { key: "bodyBackground", label: "Fundo padrão" },
  { key: "bodyForeground", label: "Texto sobre o fundo padrão", contrastWith: "bodyBackground" },
];

interface CustomColorsModalProps {
  initial: LimePaletteColors;
  onCancel: () => void;
  onConfirm: (colors: LimePaletteColors) => void;
}

/** Modal "Personalizar Cores": edita as 8 cores num rascunho; Confirmar aplica e marca a paleta "custom". */
export function CustomColorsModal({ initial, onCancel, onConfirm }: CustomColorsModalProps) {
  const [draft, setDraft] = useState<LimePaletteColors>(initial);
  return (
    <Modal open onClose={onCancel} title="Personalizar Cores" className="!max-w-xl">
      <div className="space-y-4 text-xs">
        <div>
          <h2 className="font-heading text-base font-bold text-irroba-ink">Personalizar Cores</h2>
          <p className="mt-0.5 text-zinc-500">
            Ajuste as cores, confirme e depois clique em Salvar. As cores dos botões não mudam.
          </p>
        </div>
        <div className="grid max-h-[60vh] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
          {PALETTE_COLOR_FIELDS.map((f) => (
            <ColorField
              key={f.key}
              label={f.label}
              value={draft[f.key]}
              contrastWith={f.contrastWith ? draft[f.contrastWith] : undefined}
              onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))}
            />
          ))}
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
