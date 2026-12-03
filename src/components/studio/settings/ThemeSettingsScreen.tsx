"use client";

import { useState, type ReactNode } from "react";
import { Check, Info } from "lucide-react";
import { ColorField } from "../ColorField";
import { EditorAccordion } from "../FloatingEditorPanel";
import { ToggleField } from "../fields/ToggleField";
import { LIME_PRESET_FONTS, googleFontsHref } from "../fontOptions";
import { createBinding } from "../inspector/themeBinding";
import type { StudioState } from "../useStudioState";
import { CustomColorsModal, PALETTE_COLOR_FIELDS } from "./CustomColorsModal";
import { CustomFontModal, type FontDraft } from "./CustomFontModal";
import {
  LIME_COLOR_PALETTES,
  LIME_TYPOGRAPHY_PRESETS,
  applyColorPalette,
  applyTypographyPreset,
  type LimePaletteColors,
} from "@/lib/layout-patterns/lime-presets";
import type { PaletteId, StoreBlueprint, TypographyPresetId } from "@/lib/types/blueprint";

type Theme = StoreBlueprint["theme"];
type SectionId = "palette" | "typography" | "radius" | "buttons" | "header";

const HELP: Record<SectionId, string> = {
  palette:
    "Escolha uma paleta pronta para as cores gerais do tema. Em Personalizar Cores, ajuste as cores, confirme no modal e depois clique em Salvar nesta página. Componentes com cores próprias definidas no editor mantêm essas cores.",
  typography:
    "Cada combinação define uma fonte para títulos e outra para textos. Em Personalizar Tipografia, ajuste os dois grupos separadamente e confira as amostras. Confirme no modal e clique em Salvar nesta página.",
  radius:
    "Define o arredondamento padrão dos elementos que seguem o estilo do tema. As amostras mostram cada opção. Componentes com arredondamento próprio definido no editor podem manter esse ajuste.",
  buttons:
    "Define as cores de fundo e texto dos botões primários e secundários do tema. Fundo e texto são independentes: escolha cores com contraste. Botões personalizados por componente podem manter suas próprias cores.",
  header:
    "Escolha a disposição do logo, busca e menu pelas imagens. Esta estrutura vale para toda a loja. No editor visual, os estilos do cabeçalho da Página inicial são separados dos estilos usados em todas as demais páginas.",
};

const SECTIONS: readonly { id: SectionId; title: string }[] = [
  { id: "palette", title: "Paleta de cores" },
  { id: "typography", title: "Fonte" },
  { id: "radius", title: "Arredondamento" },
  { id: "buttons", title: "Botões" },
  { id: "header", title: "Cabeçalho" },
];

const PALETTE_ORDER: readonly PaletteId[] = ["default", "orange", "indigo", "emerald", "terracotta", "sand"];
const TYPOGRAPHY_ORDER: readonly TypographyPresetId[] = ["default", "modern", "classic", "clean", "strong", "friendly"];

const RADIUS_OPTIONS: readonly { value: Theme["radius"]; label: string; px: number }[] = [
  { value: "none", label: "Sem arredondamento", px: 0 },
  { value: "small", label: "Pequeno", px: 6 },
  { value: "medium", label: "Médio", px: 12 },
  { value: "large", label: "Grande", px: 24 },
];

const HEADER_LAYOUTS: readonly { value: Theme["headerLayout"]; label: string }[] = [
  { value: "layout-1", label: "Logotipo à esquerda e categorias ao centro" },
  { value: "layout-2", label: "Logotipo à esquerda e categorias abaixo" },
  { value: "layout-3", label: "Logotipo centralizado e categorias abaixo" },
];

function themeColors(theme: Theme): LimePaletteColors {
  return {
    primaryBackground: theme.primaryBackground,
    primaryForeground: theme.primaryForeground,
    secondaryBackground: theme.secondaryBackground,
    secondaryForeground: theme.secondaryForeground,
    neutralBackground: theme.neutralBackground,
    neutralForeground: theme.neutralForeground,
    bodyBackground: theme.bodyBackground,
    bodyForeground: theme.bodyForeground,
  };
}

/** Cartão de opção (rádio) com borda verde e selo "Selecionado" quando escolhido. */
function OptionCard({
  name,
  value,
  checked,
  onSelect,
  label,
  children,
  wide = false,
}: {
  name: string;
  value: string;
  checked: boolean;
  onSelect: () => void;
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label
      className={`relative block cursor-pointer rounded-xl border-2 bg-white p-2.5 transition focus-within:ring-2 focus-within:ring-brand-500/30 ${
        checked ? "border-emerald-500 shadow-sm" : "border-zinc-200 hover:border-zinc-300"
      } ${wide ? "w-full" : ""}`}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} className="sr-only" aria-label={label} />
      {checked && (
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
          <Check className="h-3 w-3" aria-hidden="true" />
          Selecionado
        </span>
      )}
      {children}
    </label>
  );
}

function Swatches({ colors }: { colors: LimePaletteColors }) {
  return (
    <div className="flex overflow-hidden rounded-lg ring-1 ring-zinc-200">
      {PALETTE_COLOR_FIELDS.map((f) => (
        <span key={f.key} title={f.label} className="h-8 flex-1" style={{ background: colors[f.key] }} />
      ))}
    </div>
  );
}

/** Wireframe do layout do cabeçalho: pílula escura "Logotipo", pílulas claras e três círculos. */
function HeaderWireframe({ layout }: { layout: Theme["headerLayout"] }) {
  const logo = <span className="rounded-full bg-irroba-ink px-3 py-1 text-[10px] font-bold text-white">Logotipo</span>;
  const cats = (
    <span className="flex flex-wrap justify-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] text-zinc-600">
          Categoria {n}
        </span>
      ))}
    </span>
  );
  const icon = <span className="h-5 w-5 rounded-full border border-zinc-300 bg-white" />;
  const icons = (
    <span className="flex gap-1">
      {icon}
      {icon}
      {icon}
    </span>
  );
  if (layout === "layout-1") {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg bg-zinc-50 p-3">
        {logo}
        {cats}
        {icons}
      </div>
    );
  }
  if (layout === "layout-2") {
    return (
      <div className="space-y-2 rounded-lg bg-zinc-50 p-3">
        <div className="flex items-center justify-between">
          {logo}
          {icons}
        </div>
        <div className="border-t border-zinc-200 pt-2">{cats}</div>
      </div>
    );
  }
  return (
    <div className="space-y-2 rounded-lg bg-zinc-50 p-3">
      <div className="flex items-center justify-between">
        {icon}
        {logo}
        <span className="flex gap-1">
          {icon}
          {icon}
        </span>
      </div>
      <div className="border-t border-zinc-200 pt-2">{cats}</div>
    </div>
  );
}

/**
 * Tela "Configurações" do tema (Irroba design/template/settings): paleta de cores, fonte,
 * arredondamento, botões e layout do cabeçalho. Grava no blueprint; o Salvar da barra persiste.
 */
export function ThemeSettingsScreen({ studio }: { studio: StudioState }) {
  const { bp, baselineBp, updateBp } = studio;
  const theme = bp.theme;
  const b = createBinding(bp, baselineBp, updateBp);
  const [open, setOpen] = useState<Set<SectionId>>(() => new Set<SectionId>(["palette"]));
  const [colorsModal, setColorsModal] = useState(false);
  const [fontModal, setFontModal] = useState(false);

  const toggle = (id: SectionId) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const setTheme = (fn: (t: Theme) => Theme) => updateBp((prev) => ({ ...prev, theme: fn(prev.theme) }));

  const palette = theme.colorPalette ?? "custom";
  const preset = theme.typographyPreset ?? "custom";

  const paletteCard = (id: PaletteId) => {
    const colors = id === palette ? themeColors(theme) : LIME_COLOR_PALETTES[id].colors;
    return (
      <OptionCard
        key={id}
        name="color_palette"
        value={id}
        checked={id === palette}
        onSelect={() => setTheme((t) => applyColorPalette(t, id))}
        label={`Paleta ${LIME_COLOR_PALETTES[id].label}`}
      >
        <Swatches colors={colors} />
        <span className="mt-1.5 block text-xs font-semibold text-irroba-ink">{LIME_COLOR_PALETTES[id].label}</span>
      </OptionCard>
    );
  };

  const typographyCard = (id: TypographyPresetId) => {
    const p = LIME_TYPOGRAPHY_PRESETS[id];
    const heading = id === preset ? theme.headingFont : p.heading;
    const body = id === preset ? theme.bodyFont : p.body;
    const name = id === "custom" ? `${p.label}: ${heading} + ${body}` : p.label;
    return (
      <OptionCard
        key={id}
        name="typography"
        value={id}
        checked={id === preset}
        onSelect={() => setTheme((t) => applyTypographyPreset(t, id))}
        label={`Fonte ${name}`}
      >
        <span className="block truncate text-lg font-bold text-irroba-ink" style={{ fontFamily: `"${heading}", system-ui, sans-serif` }}>
          Tipografia
        </span>
        <span
          className="mt-0.5 line-clamp-2 block text-xs text-zinc-600"
          style={{ fontFamily: `"${body}", system-ui, sans-serif` }}
        >
          Lorem ipsum dolor sit amet, consectetur adipiscing elit.
        </span>
        <span className="mt-1.5 block text-[11px] font-semibold text-zinc-500">{name}</span>
      </OptionCard>
    );
  };

  // O cartão selecionado fica no topo; os demais em grade ("Personalizada" só aparece quando escolhida)
  const selectedFirst = <T extends string>(order: readonly T[], selected: T) => ({
    top: selected,
    rest: order.filter((id) => id !== selected),
  });

  const pal = selectedFirst(PALETTE_ORDER, palette);
  const typo = selectedFirst(TYPOGRAPHY_ORDER, preset);

  const render = (id: SectionId) => {
    switch (id) {
      case "palette":
        return (
          <div role="radiogroup" aria-label="Paleta de cores" className="space-y-3">
            {pal.top && paletteCard(pal.top)}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">{pal.rest.map(paletteCard)}</div>
            <button
              type="button"
              onClick={() => setColorsModal(true)}
              className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-irroba-ink hover:border-brand-300 hover:bg-brand-50/50"
            >
              Personalizar Cores
            </button>
          </div>
        );
      case "typography":
        return (
          <div role="radiogroup" aria-label="Fonte" className="space-y-3">
            {typo.top && typographyCard(typo.top)}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">{typo.rest.map(typographyCard)}</div>
            <button
              type="button"
              onClick={() => setFontModal(true)}
              className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-semibold text-irroba-ink hover:border-brand-300 hover:bg-brand-50/50"
            >
              Personalizar fontes
            </button>
          </div>
        );
      case "radius":
        return (
          <div role="radiogroup" aria-label="Arredondamento" className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {RADIUS_OPTIONS.map((o) => (
              <OptionCard
                key={o.value}
                name="border-radius"
                value={o.value}
                checked={theme.radius === o.value}
                onSelect={() => setTheme((t) => ({ ...t, radius: o.value }))}
                label={o.label}
              >
                <span
                  className="mx-auto mt-5 block h-12 w-full border-2 border-irroba-ink bg-zinc-100"
                  style={{ borderRadius: o.px }}
                  aria-hidden="true"
                />
                <span className="mt-1.5 block text-center text-xs font-semibold text-irroba-ink">{o.label}</span>
              </OptionCard>
            ))}
          </div>
        );
      case "buttons":
        return (
          <div className="space-y-3">
            <ToggleField
              label="Botão secundário com contorno (outline)"
              description="Remove o preenchimento e usa a cor de fundo do botão no texto e na borda."
              checked={theme.btnSecondaryOutline}
              onChange={(v) => b.set(["theme", "btnSecondaryOutline"], v)}
              onUndo={b.undo(["theme", "btnSecondaryOutline"])}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ColorField
                label="Fundo do botão primário"
                value={theme.btnPrimaryBackground}
                onChange={(v) => b.set(["theme", "btnPrimaryBackground"], v)}
                onUndo={b.undo(["theme", "btnPrimaryBackground"])}
              />
              <ColorField
                label="Texto do botão primário"
                value={theme.btnPrimaryColor}
                contrastWith={theme.btnPrimaryBackground}
                onChange={(v) => b.set(["theme", "btnPrimaryColor"], v)}
                onUndo={b.undo(["theme", "btnPrimaryColor"])}
              />
              <ColorField
                label="Fundo do botão secundário"
                value={theme.btnSecondaryBackground}
                onChange={(v) => b.set(["theme", "btnSecondaryBackground"], v)}
                onUndo={b.undo(["theme", "btnSecondaryBackground"])}
              />
              <ColorField
                label="Texto do botão secundário"
                value={theme.btnSecondaryColor}
                contrastWith={theme.btnSecondaryOutline ? undefined : theme.btnSecondaryBackground}
                onChange={(v) => b.set(["theme", "btnSecondaryColor"], v)}
                onUndo={b.undo(["theme", "btnSecondaryColor"])}
              />
            </div>
            <div className="flex flex-wrap gap-2 rounded-lg bg-zinc-50 p-3" aria-hidden="true">
              <span
                className="rounded-lg px-4 py-2 text-xs font-semibold"
                style={{ background: theme.btnPrimaryBackground, color: theme.btnPrimaryColor }}
              >
                Botão primário
              </span>
              <span
                className="rounded-lg border-2 px-4 py-2 text-xs font-semibold"
                style={
                  theme.btnSecondaryOutline
                    ? { borderColor: theme.btnSecondaryBackground, color: theme.btnSecondaryBackground, background: "transparent" }
                    : { borderColor: theme.btnSecondaryBackground, background: theme.btnSecondaryBackground, color: theme.btnSecondaryColor }
                }
              >
                Botão secundário
              </span>
            </div>
          </div>
        );
      case "header":
        return (
          <div className="space-y-3">
            <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Se sua loja tiver muitas categorias, recomendamos posicionar o menu abaixo do logotipo, isso ajuda a manter o
              layout mais organizado e visualmente equilibrado.
            </p>
            <div role="radiogroup" aria-label="Layout do cabeçalho" className="space-y-2.5">
              {HEADER_LAYOUTS.map((o, i) => (
                <OptionCard
                  key={o.value}
                  name="header-layout"
                  value={o.value}
                  checked={theme.headerLayout === o.value}
                  onSelect={() => setTheme((t) => ({ ...t, headerLayout: o.value }))}
                  label={`Layout ${i + 1}: ${o.label}`}
                  wide
                >
                  <span className="mb-2 block text-xs font-semibold text-irroba-ink">
                    Layout {i + 1}: <span className="font-normal text-zinc-600">{o.label}</span>
                  </span>
                  <HeaderWireframe layout={o.value} />
                </OptionCard>
              ))}
            </div>
          </div>
        );
    }
  };

  const fontDraft: FontDraft = { headingFont: theme.headingFont, bodyFont: theme.bodyFont, typography: theme.typography };

  return (
    <div className="flex-1 overflow-y-auto bg-irroba-surface">
      {/* Amostras das fontes dos pares (só visual; o preview da loja carrega as próprias fontes) */}
      <link rel="stylesheet" href={googleFontsHref([...LIME_PRESET_FONTS, theme.headingFont, theme.bodyFont])} />
      <div className="mx-auto max-w-3xl space-y-3 p-4 lg:p-6">
        <div>
          <h2 className="font-heading text-lg font-bold text-irroba-ink">Configurações</h2>
          <p className="text-xs text-zinc-500">Ajustes gerais do tema. Clique em Salvar para salvar as alterações.</p>
        </div>
        {SECTIONS.map((s) => (
          <EditorAccordion
            key={s.id}
            title={s.title}
            help={HELP[s.id]}
            open={open.has(s.id)}
            onToggle={() => toggle(s.id)}
            className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm"
          >
            {render(s.id)}
          </EditorAccordion>
        ))}
      </div>

      {colorsModal && (
        <CustomColorsModal
          initial={themeColors(theme)}
          onCancel={() => setColorsModal(false)}
          onConfirm={(colors) => {
            setTheme((t) => ({ ...t, ...colors, colorPalette: "custom" }));
            setColorsModal(false);
          }}
        />
      )}
      {fontModal && (
        <CustomFontModal
          initial={fontDraft}
          onCancel={() => setFontModal(false)}
          onConfirm={(d) => {
            setTheme((t) => ({ ...t, headingFont: d.headingFont, bodyFont: d.bodyFont, typography: d.typography, typographyPreset: "custom" }));
            setFontModal(false);
          }}
        />
      )}
    </div>
  );
}
