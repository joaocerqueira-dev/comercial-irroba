"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ChevronDown, GripVertical, X } from "lucide-react";
import { HelpButton, HelpText, useFieldHelp } from "./fields/FieldShell";

const PANEL_WIDTH = 340;
const MARGIN = 8;
const KEY_STEP = 24;

interface Point {
  x: number;
  y: number;
}

function clampToViewport(p: Point, width: number, height: number): Point {
  if (typeof window === "undefined") return p;
  const maxX = Math.max(MARGIN, window.innerWidth - width - MARGIN);
  const maxY = Math.max(MARGIN, window.innerHeight - Math.min(height, 120) - MARGIN);
  return {
    x: Math.min(Math.max(MARGIN, p.x), maxX),
    y: Math.min(Math.max(MARGIN, p.y), maxY),
  };
}

/** Altura reservada ao cabeçalho da loja no topo da área da prévia: o painel abre abaixo dela. */
export const PREVIEW_HEADER_CLEARANCE = 140;

/**
 * Posição inicial: encostado à direita da área da prévia e abaixo do cabeçalho da loja, para não
 * cobrir busca, conta e sacola. Sem a área da prévia na página, cai no canto superior direito.
 */
export function initialPanelPosition(
  viewport: { width: number; height: number },
  previewArea: { top: number; right: number } | null
): Point {
  const width = Math.min(PANEL_WIDTH, viewport.width - 2 * MARGIN);
  const right = previewArea ? Math.min(previewArea.right, viewport.width) - 16 : viewport.width - 24;
  const y = previewArea ? Math.max(112, previewArea.top + PREVIEW_HEADER_CLEARANCE) : 112;
  const maxX = Math.max(MARGIN, viewport.width - width - MARGIN);
  const maxY = Math.max(MARGIN, viewport.height - 160 - MARGIN);
  return { x: Math.min(Math.max(MARGIN, right - width), maxX), y: Math.min(Math.max(MARGIN, y), maxY) };
}

function initialPosition(): Point {
  if (typeof window === "undefined") return { x: MARGIN, y: 96 };
  const area = document.querySelector("[data-preview-area]")?.getBoundingClientRect() ?? null;
  return initialPanelPosition(
    { width: window.innerWidth, height: window.innerHeight },
    area && area.width > 0 ? { top: area.top, right: area.right } : null
  );
}

/** Campo onde Esc tem outro sentido (descartar/limpar o texto): não fecha o painel. */
function isTextEntry(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (!(el instanceof HTMLInputElement)) return false;
  return !["checkbox", "radio", "range", "button", "submit", "reset", "color", "file"].includes(el.type);
}

interface FloatingEditorPanelProps {
  title: string;
  /** Selo abaixo do título (ex.: "Estilos do cabeçalho: somente na Home"). */
  scopeBadge?: string;
  onClose: () => void;
  children: ReactNode;
  /** Rodapé fixo do painel. */
  footer?: ReactNode;
}

/**
 * Painel flutuante e arrastável do editor de tema (modelo Irroba): título, selo de escopo,
 * acordeões e rodapé. Move-se arrastando o cabeçalho ou, pelo teclado, com as setas no botão
 * "Mover painel". Esc fecha, exceto com o foco num campo de texto.
 */
export function FloatingEditorPanel({
  title,
  scopeBadge,
  onClose,
  children,
  footer = "Clique em Salvar para salvar as alterações",
}: FloatingEditorPanelProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<Point>(initialPosition);
  const dragRef = useRef<{ dx: number; dy: number } | null>(null);

  const measure = useCallback(() => {
    const rect = panelRef.current?.getBoundingClientRect();
    return { width: rect?.width || PANEL_WIDTH, height: rect?.height || 400 };
  }, []);

  const moveTo = useCallback(
    (next: Point) => {
      const { width, height } = measure();
      setPos(clampToViewport(next, width, height));
    },
    [measure]
  );

  // Mantém o painel dentro da janela ao redimensionar
  useEffect(() => {
    const onResize = () => setPos((p) => {
      const { width, height } = measure();
      return clampToViewport(p, width, height);
    });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [measure]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button:not([data-drag-handle]), a, input, select")) return;
    dragRef.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    moveTo({ x: e.clientX - dragRef.current.dx, y: e.clientY - dragRef.current.dy });
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const onHandleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const delta: Record<string, Point> = {
      ArrowLeft: { x: -KEY_STEP, y: 0 },
      ArrowRight: { x: KEY_STEP, y: 0 },
      ArrowUp: { x: 0, y: -KEY_STEP },
      ArrowDown: { x: 0, y: KEY_STEP },
    };
    const d = delta[e.key];
    if (!d) return;
    e.preventDefault();
    moveTo({ x: pos.x + d.x, y: pos.y + d.y });
  };

  const onPanelKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      if (isTextEntry(e.target)) return;
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={onPanelKeyDown}
      style={{
        left: pos.x,
        top: pos.y,
        width: `min(${PANEL_WIDTH}px, calc(100vw - ${2 * MARGIN}px))`,
        maxHeight: `max(160px, calc(100vh - ${pos.y + MARGIN}px))`,
      }}
      className="fixed z-40 flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white text-xs shadow-2xl"
      data-floating-editor-panel
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="flex cursor-grab touch-none select-none items-start gap-2 border-b border-zinc-100 px-3 pb-2.5 pt-3 active:cursor-grabbing"
      >
        <button
          type="button"
          data-drag-handle
          onKeyDown={onHandleKeyDown}
          aria-label="Mover painel (use as setas)"
          title="Arraste para mover o painel"
          className="mt-0.5 rounded p-0.5 text-zinc-400 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <GripVertical className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="font-heading text-sm font-bold text-irroba-ink">
            {title}
          </h2>
          {scopeBadge && (
            <span className="mt-1 inline-flex rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-200/70">
              {scopeBadge}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Fechar painel ${title}`}
          className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 hover:text-irroba-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>

      {footer && (
        <div className="border-t border-zinc-100 bg-irroba-surface px-3 py-2 text-center text-[11px] font-medium text-zinc-500">
          {footer}
        </div>
      )}
    </div>
  );
}

interface EditorAccordionProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  /** (i) "Como configurar" da seção inteira. */
  help?: string;
  /** Classes do contêiner (o painel flutuante usa divisórias; a tela Configurações, cartões). */
  className?: string;
}

/** Acordeão do editor: botão com aria-expanded que mostra/esconde a região. */
export function EditorAccordion({
  title,
  open,
  onToggle,
  children,
  help,
  className = "border-b border-zinc-100 last:border-b-0",
}: EditorAccordionProps) {
  const regionId = useId();
  const buttonId = `${regionId}-button`;
  const { helpId, helpOpen, toggleHelp } = useFieldHelp();
  return (
    <section className={className}>
      <div className="flex items-center gap-1 pr-3">
        <button
          id={buttonId}
          type="button"
          aria-expanded={open}
          aria-controls={regionId}
          onClick={onToggle}
          className="flex min-h-[40px] flex-1 items-center justify-between gap-2 px-3 py-2 text-left font-heading text-xs font-semibold text-irroba-ink hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500/40"
        >
          <span>{title}</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
        {help && <HelpButton label={title} open={helpOpen} controls={helpId} onToggle={toggleHelp} />}
      </div>
      {help && (
        <div className="px-3">
          <HelpText id={helpId} open={helpOpen}>
            {help}
          </HelpText>
        </div>
      )}
      <div id={regionId} role="region" aria-labelledby={buttonId} hidden={!open} className="space-y-3 px-3 pb-3 pt-1">
        {open ? children : null}
      </div>
    </section>
  );
}
