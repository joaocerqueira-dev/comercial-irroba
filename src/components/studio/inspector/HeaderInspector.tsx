"use client";

import { useEffect, useRef, useState } from "react";
import { ColorField } from "../ColorField";
import { EditorAccordion } from "../FloatingEditorPanel";
import { FieldShell } from "../fields/FieldShell";
import { ImageField } from "../fields/ImageField";
import { RangeField, formatPercent, formatPx } from "../fields/RangeField";
import { FONT_SIZE_12_18_OPTIONS, SelectField } from "../fields/SelectField";
import {
  DECORATION_OPTIONS,
  FLEX_ALIGN_OPTIONS,
  SegmentedField,
  TRANSFORM_OPTIONS,
  YES_NO_OPTIONS,
  type SegmentedOption,
} from "../fields/SegmentedField";
import { ToggleField } from "../fields/ToggleField";
import type { InspectorTargetId, PageScope } from "../inspectorTargets";
import { HeaderCategoriesEditor } from "./HeaderCategoriesEditor";
import { createBinding, type Binding, type BpPath } from "./themeBinding";
import type { InspectorTargetProps } from "./types";
import type { HeaderScopeStyle } from "@/lib/types/blueprint";

/** Acordeões do painel "Cabeçalho", na ordem do LIME. */
export const HEADER_SECTIONS = [
  { id: "layout", title: "Layout" },
  { id: "menu", title: "Aparência padrão do menu" },
  { id: "menuHover", title: "Aparência na interação" },
  { id: "buttons", title: "Aparência padrão dos botões" },
  { id: "buttonsHover", title: "Aparência na interação no cabeçalho" },
  { id: "mobileIcons", title: "Ícones no mobile" },
  { id: "categoryLink", title: "Links das categorias" },
  { id: "subcategory", title: "Subcategorias" },
  { id: "logo", title: "Logotipo" },
] as const;

export type HeaderSectionId = (typeof HEADER_SECTIONS)[number]["id"];

/** Área clicada na prévia → acordeão aberto no painel. */
export const HEADER_TARGET_SECTION: Partial<Record<InspectorTargetId, HeaderSectionId>> = {
  header: "layout",
  "header-nav": "categoryLink",
  "header-subcategories": "subcategory",
  "header-buttons": "buttons",
  "header-logo": "logo",
};

/** Selo de escopo do painel, conforme a página escolhida na barra. */
export function headerScopeBadge(page: PageScope): string {
  return page === "product"
    ? "Estilos do cabeçalho: demais páginas (fora da Home)"
    : "Estilos do cabeçalho: somente na Home";
}

const HELP = {
  position:
    "Padrão acompanha o fluxo da página; Fixo ao rolar gruda no topo; Fixo na tela fica sobre o conteúdo (banner).",
  hideOnScroll:
    "Oculta o cabeçalho ao rolar para baixo e volta a mostrá-lo ao rolar para cima. Use com um cabeçalho fixo para liberar espaço durante a leitura.",
  filled:
    "Remove o espaçamento externo e os cantos arredondados do cabeçalho, estendendo seu fundo até as bordas da página. Esta configuração é compartilhada entre a Página inicial e as demais páginas.",
  menuHover:
    "Fundo do cabeçalho ao passar o mouse sobre ele ou após rolar a página. Também é usado com a busca, menu lateral ou menu suspenso do cabeçalho aberto.",
  buttonsHoverBackground:
    "Fundo dos botões quando o mouse está sobre o cabeçalho ou a página já foi rolada. Não é necessário passar o mouse diretamente sobre cada botão.",
  buttonsHoverForeground:
    "Cor dos textos e ícones dos botões quando o mouse está sobre o cabeçalho ou a página já foi rolada. Combine com o fundo dos botões nesse mesmo estado.",
  categoryHover: "Cor dos nomes das categorias ao passar o mouse sobre o cabeçalho ou após rolar a página.",
  logoFilter:
    "Aplica tons de cinza e inverte as cores do logo ao passar o mouse sobre o cabeçalho ou após rolar a página. O efeito também aparece com a busca ou o menu do cabeçalho aberto.",
  logoHome:
    "Imagem do logo usada na Página inicial no estado inicial do cabeçalho. Para alterar o logo das outras páginas, selecione Produto ou outra página no editor.",
  logoHomeHover:
    "Logo da Página inicial ao passar o mouse sobre o cabeçalho ou após rolar a página, também usado com menus ou busca abertos. No celular, essa imagem também pode ser usada como logo principal.",
  logoOther:
    "Imagem do logo usada em todas as páginas fora da Home, incluindo Produto e Categoria. A Página inicial mantém seu próprio logo.",
  logoOtherHover:
    "Logo das demais páginas ao passar o mouse sobre o cabeçalho ou após rolar a página, também usado com menus ou busca abertos. No celular, essa imagem também pode ser usada como logo principal.",
} as const;

const POSITION_OPTIONS = [
  { value: "relative", label: "Padrão" },
  { value: "sticky", label: "Fixo ao rolar" },
  { value: "fixed", label: "Fixo na tela (sobrepõe conteúdo)" },
] as const;

const LOGO_FILTER_OPTIONS: readonly SegmentedOption<HeaderScopeStyle["logo"]["hoverFilter"]>[] = [
  { value: "none", label: "Nenhum" },
  { value: "grayscale(100%) invert(1)", label: "Cinza e inverter" },
];

/** Campo de cor ligado a um caminho do blueprint. */
function BoundColor({ b, label, path, help, placeholder }: { b: Binding; label: string; path: BpPath; help?: string; placeholder?: string }) {
  return (
    <ColorField
      label={label}
      value={b.get<string>(path) ?? ""}
      onChange={(v) => b.set(path, v)}
      onUndo={b.undo(path)}
      help={help}
      placeholder={placeholder}
    />
  );
}

function BoundOpacity({ b, label, path, help }: { b: Binding; label: string; path: BpPath; help?: string }) {
  return (
    <RangeField
      label={label}
      value={b.get<number>(path) ?? 1}
      min={0}
      max={1}
      step={0.01}
      format={formatPercent}
      onChange={(v) => b.set(path, v)}
      onUndo={b.undo(path)}
      help={help}
    />
  );
}

function BoundBlur({ b, label, path }: { b: Binding; label: string; path: BpPath }) {
  return (
    <RangeField
      label={label}
      value={b.get<number>(path) ?? 0}
      min={0}
      max={100}
      step={1}
      format={formatPx}
      onChange={(v) => b.set(path, v)}
      onUndo={b.undo(path)}
    />
  );
}

/** Limita o tamanho do logo a 0–2000 px inteiros (0 = automático). */
function clampLogoPx(n: number): number {
  return Math.max(0, Math.min(2000, Math.round(Number.isFinite(n) ? n : 0)));
}

/**
 * Novo par Largura/Altura quando um lado é confirmado. Com proporção (largura/altura) conhecida e
 * valor > 0, o outro lado acompanha a proporção e nunca fica abaixo de 1 px. Valor 0 (automático)
 * altera só o lado editado.
 */
export function resizeLogoPair(
  side: "w" | "h",
  typed: number,
  current: { w: number; h: number },
  ratio: number | null
): { w: number; h: number } {
  const v = clampLogoPx(typed);
  const hasRatio = ratio !== null && Number.isFinite(ratio) && ratio > 0;
  if (side === "w") {
    if (v > 0 && hasRatio) return { w: v, h: Math.max(1, clampLogoPx(v / ratio)) };
    return { w: v, h: current.h };
  }
  if (v > 0 && hasRatio) return { w: Math.max(1, clampLogoPx(v * ratio)), h: v };
  return { w: current.w, h: v };
}

type LogoNatural = { w: number; h: number } | null;

/** Proporção (largura/altura) para o par: a salva (dois lados > 0) ou a natural da imagem. */
export function logoPairRatio(current: { w: number; h: number }, natural: LogoNatural): number | null {
  if (current.w > 0 && current.h > 0) return current.w / current.h;
  if (natural && natural.w > 0 && natural.h > 0) return natural.w / natural.h;
  return null;
}

/**
 * Tamanho exibido de um lado do logo: o salvo, se > 0; com o lado em 0 (automático), o tamanho
 * natural da imagem, escalado pelo outro lado quando ele estiver definido. Sem imagem, 0.
 */
/** Altura com que o preview exibe o logo quando largura e altura estão em 0 (automático). */
export const LOGO_AUTO_HEIGHT_PX = 40;

export function displayedLogoSide(side: "w" | "h", current: { w: number; h: number }, natural: LogoNatural): number {
  const own = side === "w" ? current.w : current.h;
  if (own > 0) return own;
  const other = side === "w" ? current.h : current.w;
  // Com 0x0 o compilador exibe o logo com LOGO_AUTO_HEIGHT_PX de altura (context.ts, --logo-height).
  if (other <= 0 && side === "h") return LOGO_AUTO_HEIGHT_PX;
  if (!natural || natural.w <= 0 || natural.h <= 0) return 0;
  const ratio = natural.w / natural.h;
  if (other > 0) return clampLogoPx(side === "w" ? other * ratio : other / ratio);
  return clampLogoPx(LOGO_AUTO_HEIGHT_PX * ratio);
}

/** Tamanho natural da imagem do logo (null enquanto carrega, sem URL ou com erro). */
function useNaturalImageSize(url: string | undefined): LogoNatural {
  const [size, setSize] = useState<{ url: string; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!url || typeof Image === "undefined") return;
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (alive && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setSize({ url, w: img.naturalWidth, h: img.naturalHeight });
      }
    };
    img.src = url;
    return () => {
      alive = false;
      img.onload = null;
    };
  }, [url]);
  return size && size.url === url ? { w: size.w, h: size.h } : null;
}

/** Passo dos campos Largura/Altura do logo (igual ao `step` padrão do input number). */
const LOGO_SIZE_STEP = 1;

/**
 * Um `onChange` de input number é um passo discreto (setas do spinner, roda do mouse) quando
 * muda o valor em exatamente um `step` e não veio de digitação. Digitar, colar e apagar geram
 * `InputEvent` com `inputType` preenchido; o spinner e a roda disparam um `input` sem ele.
 */
export function isDiscreteStep(prev: number, next: number, inputType: string | undefined): boolean {
  if (inputType) return false;
  if (!Number.isFinite(prev) || !Number.isFinite(next)) return false;
  return Math.abs(next - prev) === LOGO_SIZE_STEP;
}

/**
 * Par Largura/Altura do logo (px; 0 = automático). Digitar só muda o rascunho do campo; a
 * proporção é aplicada ao confirmar (sair do campo ou Enter). Passos discretos (spinner,
 * ArrowUp/ArrowDown, roda do mouse) confirmam na hora. A proporção vem do valor salvo (ou, com um
 * lado em 0, do tamanho natural da imagem) e é mantida entre edições seguidas, para o
 * arredondamento não acumular erro. Um passo a partir de 0 parte do tamanho exibido; sem imagem
 * carregada, não faz nada (o lado continua automático).
 */
function LogoSizePair({
  b,
  title,
  widthKey,
  heightKey,
  logoUrl,
}: {
  b: Binding;
  title: string;
  widthKey: string;
  heightKey: string;
  logoUrl?: string;
}) {
  const base = ["visualOverrides", "header", "logoSize"] as const;
  const wPath = [...base, widthKey];
  const hPath = [...base, heightKey];
  const w = b.get<number>(wPath) ?? 0;
  const h = b.get<number>(hPath) ?? 0;
  const [draft, setDraft] = useState<{ w?: string; h?: string }>({});
  const ratioRef = useRef<{ ratio: number; w: number; h: number } | null>(null);
  const natural = useNaturalImageSize(logoUrl);

  const apply = (side: "w" | "h", typed: number) => {
    setDraft((d) => ({ ...d, [side]: undefined }));
    if (!Number.isFinite(typed)) return;
    const kept = ratioRef.current;
    const ratio = kept && kept.w === w && kept.h === h ? kept.ratio : logoPairRatio({ w, h }, natural);
    const next = resizeLogoPair(side, typed, { w, h }, ratio);
    if (next.w !== w) b.set(wPath, next.w);
    if (next.h !== h) b.set(hPath, next.h);
    ratioRef.current = ratio !== null && next.w > 0 && next.h > 0 ? { ratio, w: next.w, h: next.h } : null;
  };

  const commit = (side: "w" | "h") => {
    const text = draft[side];
    if (text === undefined) return;
    if (text.trim() === "") {
      setDraft((d) => ({ ...d, [side]: undefined }));
      return;
    }
    apply(side, Number(text));
  };

  /** Valor que o campo mostra agora (rascunho, se houver, ou o salvo). */
  const shown = (side: "w" | "h") => {
    const text = draft[side];
    if (text !== undefined && text.trim() !== "") return Number(text);
    return side === "w" ? w : h;
  };

  /** Passo discreto (±1): parte do rascunho, do valor salvo ou, em 0, do tamanho exibido. */
  const step = (side: "w" | "h", delta: number) => {
    const from = draft[side] !== undefined && draft[side]!.trim() !== "" ? shown(side) : displayedLogoSide(side, { w, h }, natural);
    if (from === 0 && (side === "w" ? w : h) === 0) {
      // Sem imagem carregada não há tamanho exibido conhecido: o lado continua automático.
      setDraft((d) => ({ ...d, [side]: undefined }));
      return;
    }
    apply(side, clampLogoPx(from + delta));
  };

  const undoW = b.undo(wPath);
  const undoH = b.undo(hPath);
  const undo =
    undoW || undoH
      ? () => {
          ratioRef.current = null;
          setDraft({});
          undoW?.();
          undoH?.();
        }
      : undefined;
  return (
    <FieldShell label={title} labelFor={false} onUndo={undo}>
      {({ labelId }) => (
        <div role="group" aria-labelledby={labelId} className="grid grid-cols-2 gap-2">
          {(
            [
              ["Largura", "w", w],
              ["Altura", "h", h],
            ] as const
          ).map(([name, side, val]) => (
            <label key={name} className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-500 focus-within:border-brand-500">
              <span className="shrink-0">{name}</span>
              <input
                type="number"
                min={0}
                max={2000}
                value={draft[side] ?? String(val)}
                aria-label={`${title}: ${name} (px)`}
                onChange={(e) => {
                  const text = e.target.value;
                  const inputType = (e.nativeEvent as Partial<InputEvent>).inputType;
                  if (text.trim() !== "" && isDiscreteStep(shown(side), Number(text), inputType)) {
                    step(side, Number(text) > shown(side) ? LOGO_SIZE_STEP : -LOGO_SIZE_STEP);
                    return;
                  }
                  setDraft((d) => ({ ...d, [side]: text }));
                }}
                onBlur={() => commit(side)}
                onKeyDown={(e) => {
                  if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.altKey && !e.metaKey && !e.ctrlKey) {
                    // Passo pelo teclado: aplicado aqui (com a proporção) em vez de depender do
                    // evento que o navegador dispararia depois.
                    e.preventDefault();
                    step(side, e.key === "ArrowUp" ? LOGO_SIZE_STEP : -LOGO_SIZE_STEP);
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    commit(side);
                  } else if (e.key === "Escape" && draft[side] !== undefined) {
                    // Descarta o rascunho sem fechar o painel.
                    e.stopPropagation();
                    setDraft((d) => ({ ...d, [side]: undefined }));
                  }
                }}
                className="w-full min-w-0 bg-transparent text-right font-mono text-xs text-zinc-800 outline-none"
              />
              <span className="shrink-0">px</span>
            </label>
          ))}
        </div>
      )}
    </FieldShell>
  );
}

/**
 * Painel "Cabeçalho" (Tema LIME): os 9 acordeões na ordem do LIME. As seções 2 a 9 editam
 * `header.home` ou `header.otherPages`, conforme a página escolhida na barra; "Expandir cabeçalho"
 * e o tamanho do logo são compartilhados. O alvo clicado na prévia abre o acordeão correspondente.
 */
export function HeaderInspector({
  previewId,
  bp,
  baselineBp,
  onUpdateBp,
  selection,
  pageScope = "home",
  categoryDraft,
  onCategoryDraftChange,
}: InspectorTargetProps) {
  const [open, setOpen] = useState<HeaderSectionId | null>(HEADER_TARGET_SECTION[selection.targetId] ?? "layout");
  const b = createBinding(bp, baselineBp, onUpdateBp);
  const scopeKey = pageScope === "product" ? "otherPages" : "home";
  const S = (...rest: string[]): BpPath => ["visualOverrides", "header", scopeKey, ...rest];
  const scope = bp.visualOverrides.header[scopeKey];
  const isHome = scopeKey === "home";

  const toggle = (id: HeaderSectionId) => setOpen((cur) => (cur === id ? null : id));

  const render = (id: HeaderSectionId) => {
    switch (id) {
      case "layout":
        return (
          <>
            <SelectField
              label="Posicionamento"
              value={scope.position}
              options={POSITION_OPTIONS}
              onChange={(v) => b.set(S("position"), v)}
              onUndo={b.undo(S("position"))}
              help={HELP.position}
            />
            <SegmentedField
              label="Ocultar cabeçalho ao rolar"
              value={scope.hideOnScroll}
              options={YES_NO_OPTIONS}
              onChange={(v) => b.set(S("hideOnScroll"), v)}
              onUndo={b.undo(S("hideOnScroll"))}
              help={HELP.hideOnScroll}
            />
            <SegmentedField
              label="Expandir cabeçalho"
              value={bp.visualOverrides.header.filled}
              options={YES_NO_OPTIONS}
              onChange={(v) => b.set(["visualOverrides", "header", "filled"], v)}
              onUndo={b.undo(["visualOverrides", "header", "filled"])}
              help={HELP.filled}
            />
            <SegmentedField
              label="Aplicar transição de cores"
              value={scope.gradientEnabled}
              options={YES_NO_OPTIONS}
              onChange={(v) => b.set(S("gradientEnabled"), v)}
              onUndo={b.undo(S("gradientEnabled"))}
            />
          </>
        );
      case "menu":
        return (
          <>
            <BoundColor b={b} label="Cor de fundo" path={S("menu", "background")} />
            {/* "Cor de fundo secundária" (menu.backgroundSecondary) fica oculta: o efeito no LIME não é
                conhecido e o compilador deixou de emitir a variável. O campo continua no schema. */}
            {scope.gradientEnabled && (
              <>
                <BoundColor b={b} label="Cor inicial do gradiente" path={S("menu", "gradientStart")} />
                <BoundColor b={b} label="Cor final do gradiente" path={S("menu", "gradientEnd")} />
              </>
            )}
            <BoundOpacity b={b} label="Transparência" path={S("menu", "opacity")} />
            <BoundBlur b={b} label="Desfoque" path={S("menu", "blurPx")} />
          </>
        );
      case "menuHover":
        return (
          <>
            <BoundColor b={b} label="Cor de fundo" path={S("menuHover", "background")} help={HELP.menuHover} />
            <BoundOpacity b={b} label="Opacidade" path={S("menuHover", "opacity")} />
          </>
        );
      case "buttons":
        return (
          <>
            <BoundColor b={b} label="Cor de fundo" path={S("buttons", "background")} />
            <BoundOpacity b={b} label="Opacidade do fundo" path={S("buttons", "opacity")} />
            <BoundColor b={b} label="Cor do texto" path={S("buttons", "foreground")} />
            <BoundColor b={b} label="Cor da busca" path={S("buttons", "searchForeground")} />
          </>
        );
      case "buttonsHover":
        return (
          <>
            <BoundColor b={b} label="Cor de fundo" path={S("buttonsHover", "background")} help={HELP.buttonsHoverBackground} />
            <BoundOpacity b={b} label="Opacidade do fundo" path={S("buttonsHover", "opacity")} />
            <BoundColor b={b} label="Cor do texto" path={S("buttonsHover", "foreground")} help={HELP.buttonsHoverForeground} />
            <BoundColor b={b} label="Cor da busca" path={S("buttonsHover", "searchForeground")} />
          </>
        );
      case "mobileIcons":
        return (
          <>
            <BoundColor b={b} label="Cor de fundo" path={S("mobileIcons", "background")} />
            <BoundOpacity b={b} label="Opacidade do fundo" path={S("mobileIcons", "opacity")} />
            <BoundColor b={b} label="Cor dos ícones" path={S("mobileIcons", "foreground")} />
            <BoundColor b={b} label="Cor de fundo ao tocar" path={S("mobileIcons", "backgroundHover")} />
            <BoundOpacity b={b} label="Opacidade do fundo ao tocar" path={S("mobileIcons", "opacityHover")} />
            <BoundColor b={b} label="Cor dos ícones ao tocar" path={S("mobileIcons", "foregroundHover")} />
          </>
        );
      case "categoryLink":
        return (
          <>
            <BoundColor b={b} label="Cor do texto" path={S("categoryLink", "foreground")} />
            <BoundColor b={b} label="Cor do texto (interação)" path={S("categoryLink", "foregroundHover")} help={HELP.categoryHover} />
            <SelectField
              label="Tamanho da Fonte"
              value={scope.categoryLink.fontSize}
              options={FONT_SIZE_12_18_OPTIONS}
              onChange={(v) => b.set(S("categoryLink", "fontSize"), v)}
              onUndo={b.undo(S("categoryLink", "fontSize"))}
            />
            <SegmentedField
              label="Decoração"
              value={scope.categoryLink.decoration}
              options={DECORATION_OPTIONS}
              onChange={(v) => b.set(S("categoryLink", "decoration"), v)}
              onUndo={b.undo(S("categoryLink", "decoration"))}
            />
            <SegmentedField
              label="Formato de texto"
              value={scope.categoryLink.transform}
              options={TRANSFORM_OPTIONS}
              onChange={(v) => b.set(S("categoryLink", "transform"), v)}
              onUndo={b.undo(S("categoryLink", "transform"))}
            />
            <SegmentedField
              label="Alinhamento"
              value={scope.categoryLink.align}
              options={FLEX_ALIGN_OPTIONS}
              onChange={(v) => b.set(S("categoryLink", "align"), v)}
              onUndo={b.undo(S("categoryLink", "align"))}
            />
            <HeaderCategoriesEditor
              bp={bp}
              onUpdateBp={onUpdateBp}
              draft={categoryDraft}
              onDraftChange={onCategoryDraftChange}
            />
          </>
        );
      case "subcategory":
        return (
          <>
            <BoundColor b={b} label="Cor de fundo" path={S("subcategory", "background")} />
            <BoundOpacity b={b} label="Opacidade do fundo" path={S("subcategory", "opacity")} />
            <BoundBlur b={b} label="Desfoque" path={S("subcategory", "blurPx")} />
            <BoundColor b={b} label="Cor do texto" path={S("subcategory", "foreground")} />
            <SelectField
              label="Tamanho da Fonte"
              value={scope.subcategory.fontSize}
              options={FONT_SIZE_12_18_OPTIONS}
              onChange={(v) => b.set(S("subcategory", "fontSize"), v)}
              onUndo={b.undo(S("subcategory", "fontSize"))}
            />
            <SegmentedField
              label="Decoração"
              value={scope.subcategory.decoration}
              options={DECORATION_OPTIONS}
              onChange={(v) => b.set(S("subcategory", "decoration"), v)}
              onUndo={b.undo(S("subcategory", "decoration"))}
            />
            <SegmentedField
              label="Formato de texto"
              value={scope.subcategory.transform}
              options={TRANSFORM_OPTIONS}
              onChange={(v) => b.set(S("subcategory", "transform"), v)}
              onUndo={b.undo(S("subcategory", "transform"))}
            />
            <SegmentedField
              label="Alinhamento"
              value={scope.subcategory.align}
              options={FLEX_ALIGN_OPTIONS}
              onChange={(v) => b.set(S("subcategory", "align"), v)}
              onUndo={b.undo(S("subcategory", "align"))}
            />
            <ToggleField
              label="Negrito"
              checked={scope.subcategory.bold}
              onChange={(v) => b.set(S("subcategory", "bold"), v)}
              onUndo={b.undo(S("subcategory", "bold"))}
            />
            <ToggleField
              label="Itálico"
              checked={scope.subcategory.italic}
              onChange={(v) => b.set(S("subcategory", "italic"), v)}
              onUndo={b.undo(S("subcategory", "italic"))}
            />
            <p className="text-[11px] text-zinc-500">
              Os itens de cada subcategoria são editados em Links das categorias (botão + ao lado da categoria).
            </p>
          </>
        );
      case "logo":
        return (
          <>
            <SegmentedField
              label="Efeito na interação"
              value={scope.logo.hoverFilter}
              options={LOGO_FILTER_OPTIONS}
              onChange={(v) => b.set(S("logo", "hoverFilter"), v)}
              onUndo={b.undo(S("logo", "hoverFilter"))}
              help={HELP.logoFilter}
            />
            <ImageField
              previewId={previewId}
              label={isHome ? "Logo da Página inicial" : "Logo das demais páginas"}
              value={scope.logo.url || bp.brand.logoUrl}
              onChange={(v) => b.set(S("logo", "url"), v === bp.brand.logoUrl ? "" : v)}
              onUndo={b.undo(S("logo", "url"))}
              help={isHome ? HELP.logoHome : HELP.logoOther}
            />
            <ImageField
              previewId={previewId}
              label={isHome ? "Logo da Página inicial na interação" : "Logo das demais páginas na interação"}
              value={scope.logo.hoverUrl}
              onChange={(v) => b.set(S("logo", "hoverUrl"), v)}
              onUndo={b.undo(S("logo", "hoverUrl"))}
              help={isHome ? HELP.logoHomeHover : HELP.logoOtherHover}
            />
            <LogoSizePair b={b} title="Largura / Altura" widthKey="widthPx" heightKey="heightPx" logoUrl={scope.logo.url || bp.brand.logoUrl} />
            <LogoSizePair
              b={b}
              title="Largura / Altura no mobile"
              widthKey="mobileWidthPx"
              heightKey="mobileHeightPx"
              logoUrl={scope.logo.url || bp.brand.logoUrl}
            />
            <p className="text-[11px] text-zinc-500">0 = tamanho automático. O tamanho vale para todas as páginas.</p>
          </>
        );
    }
  };

  return (
    <div>
      {HEADER_SECTIONS.map((s) => (
        <EditorAccordion key={s.id} title={s.title} open={open === s.id} onToggle={() => toggle(s.id)}>
          {render(s.id)}
        </EditorAccordion>
      ))}
    </div>
  );
}
