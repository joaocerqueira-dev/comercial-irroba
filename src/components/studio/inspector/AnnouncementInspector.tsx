"use client";

import { useState } from "react";
import { AnnouncementBarControls } from "../AnnouncementBarControls";
import { ColorField } from "../ColorField";
import { EditorAccordion } from "../FloatingEditorPanel";
import { RangeField, formatPercent, formatPx } from "../fields/RangeField";
import { FONT_SIZE_12_18_OPTIONS, SelectField } from "../fields/SelectField";
import { DECORATION_OPTIONS, SegmentedField, TRANSFORM_OPTIONS } from "../fields/SegmentedField";
import { ToggleField } from "../fields/ToggleField";
import { createBinding, type BpPath } from "./themeBinding";
import type { InspectorTargetProps } from "./types";
import { LIME_ANNOUNCEMENT_DEFAULTS } from "@/lib/layout-patterns/lime-presets";

const TARJA_SECTIONS = [
  { id: "appearance", title: "Aparência" },
  { id: "typography", title: "Tipografia" },
  { id: "messages", title: "Mensagens" },
] as const;

type TarjaSectionId = (typeof TARJA_SECTIONS)[number]["id"];

/** Arredondamento sugerido ao desligar "seguir o tema" (o --default-radius do LIME). */
const LIME_DEFAULT_RADIUS_PX = 80;

/**
 * Painel "Tarja informativa" (overline do LIME): Aparência e Tipografia como no LIME.
 * "Mensagens" é do Studio (no LIME o texto fica no módulo, fora do editor de tema).
 */
export function AnnouncementInspector({ bp, baselineBp, onUpdateBp }: InspectorTargetProps) {
  const [open, setOpen] = useState<TarjaSectionId | null>("appearance");
  const b = createBinding(bp, baselineBp, onUpdateBp);
  const A = (key: string): BpPath => ["visualOverrides", "announcement", key];
  const ann = bp.visualOverrides.announcement;
  const radiusPx = ann.radiusPx ?? null;

  const render = (id: TarjaSectionId) => {
    switch (id) {
      case "appearance":
        return (
          <>
            <ColorField
              label="Cor de fundo"
              value={ann.background}
              onChange={(v) => b.set(A("background"), v)}
              onUndo={b.undo(A("background"))}
            />
            <RangeField
              label="Opacidade do fundo"
              value={ann.opacity ?? LIME_ANNOUNCEMENT_DEFAULTS.opacity}
              min={0}
              max={1}
              step={0.01}
              format={formatPercent}
              onChange={(v) => b.set(A("opacity"), v)}
              onUndo={b.undo(A("opacity"))}
            />
            <ColorField
              label="Cor do texto"
              value={ann.foreground}
              contrastWith={ann.background}
              onChange={(v) => b.set(A("foreground"), v)}
              onUndo={b.undo(A("foreground"))}
            />
            <ToggleField
              label="Arredondamento do tema"
              description="Segue o arredondamento do tema (sem cantos com o cabeçalho expandido)."
              checked={radiusPx === null}
              onChange={(v) => b.set(A("radiusPx"), v ? null : LIME_DEFAULT_RADIUS_PX)}
              onUndo={b.undo(A("radiusPx"))}
            />
            {radiusPx !== null && (
              <RangeField
                label="Arredondamento"
                value={radiusPx}
                min={0}
                max={200}
                step={1}
                format={formatPx}
                onChange={(v) => b.set(A("radiusPx"), v)}
              />
            )}
          </>
        );
      case "typography":
        return (
          <>
            <SelectField
              label="Tamanho da fonte"
              value={ann.fontSizePx ?? LIME_ANNOUNCEMENT_DEFAULTS.fontSizePx}
              options={FONT_SIZE_12_18_OPTIONS}
              onChange={(v) => b.set(A("fontSizePx"), v)}
              onUndo={b.undo(A("fontSizePx"))}
            />
            <SegmentedField
              label="Formato de texto"
              value={ann.transform ?? LIME_ANNOUNCEMENT_DEFAULTS.transform}
              options={TRANSFORM_OPTIONS}
              onChange={(v) => b.set(A("transform"), v)}
              onUndo={b.undo(A("transform"))}
            />
            <SegmentedField
              label="Decoração"
              value={ann.decoration ?? LIME_ANNOUNCEMENT_DEFAULTS.decoration}
              options={DECORATION_OPTIONS}
              onChange={(v) => b.set(A("decoration"), v)}
              onUndo={b.undo(A("decoration"))}
            />
            <ToggleField
              label="Negrito"
              checked={ann.bold ?? false}
              onChange={(v) => b.set(A("bold"), v)}
              onUndo={b.undo(A("bold"))}
            />
            <ToggleField
              label="Itálico"
              checked={ann.italic ?? false}
              onChange={(v) => b.set(A("italic"), v)}
              onUndo={b.undo(A("italic"))}
            />
          </>
        );
      case "messages":
        return <AnnouncementBarControls bp={bp} onUpdateBp={onUpdateBp} showColors={false} />;
    }
  };

  return (
    <div>
      {TARJA_SECTIONS.map((s) => (
        <EditorAccordion
          key={s.id}
          title={s.title}
          open={open === s.id}
          onToggle={() => setOpen((cur) => (cur === s.id ? null : s.id))}
        >
          {render(s.id)}
        </EditorAccordion>
      ))}
    </div>
  );
}
