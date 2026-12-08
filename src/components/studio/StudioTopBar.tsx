"use client";

import { useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Code2,
  Columns2,
  Copy,
  ExternalLink,
  Monitor,
  MoreHorizontal,
  Paintbrush,
  Save,
  Settings2,
  Smartphone,
  Tablet,
} from "lucide-react";
import Link from "next/link";
import { Modal } from "@/components/ui/Modal";
import { SharePanel } from "@/components/studio/SharePanel";
import { IrrobaLogo } from "@/components/ui/IrrobaLogo";
import type { PageScope } from "@/components/studio/inspectorTargets";
import type { EditorMode, StudioDevice, StudioState } from "@/components/studio/useStudioState";

interface StudioTopBarProps {
  studio: StudioState;
  sourceUrl: string;
  detectedPlatform: string;
}

const DEVICES: readonly { id: StudioDevice; label: string; Icon: typeof Monitor }[] = [
  { id: "desktop", label: "Desktop", Icon: Monitor },
  { id: "tablet", label: "Tablet", Icon: Tablet },
  { id: "mobile", label: "Mobile", Icon: Smartphone },
];

const PAGES: readonly { id: PageScope; label: string }[] = [
  { id: "home", label: "Página Inicial" },
  { id: "product", label: "Produto" },
];

/**
 * Barra superior no modelo do editor da Irroba: Voltar | Tema | Configurações | seletor de página e
 * Desktop/Tablet/Mobile (só no modo Tema) | Salvar | Compartilhar | Ver prévia.
 * Comparar e Exportar (do Studio, sem equivalente na Irroba) ficam no menu "Mais".
 */
export function StudioTopBar({ studio, sourceUrl, detectedPlatform }: StudioTopBarProps) {
  const {
    id,
    slug,
    router,
    bp,
    activeTab,
    setActiveTab,
    editorMode,
    setEditorMode,
    editorModeTabs,
    pageScope,
    setPageScope,
    device,
    setDevice,
    isSaving,
    hasUnsavedChanges,
    savedNotice,
    workspacePanelId,
    handleSave,
  } = studio;

  const [shareOpen, setShareOpen] = useState(false);
  const moreRef = useRef<HTMLDetailsElement | null>(null);
  const closeMore = () => {
    if (moreRef.current) moreRef.current.open = false;
  };
  const isThemeView = activeTab === "preview" && editorMode === "tema";

  const modeButton = (mode: EditorMode, label: string, Icon: typeof Monitor) => {
    const selected = activeTab === "preview" && editorMode === mode;
    return (
      <button
        type="button"
        {...editorModeTabs.getTabProps(mode, workspacePanelId)}
        onClick={() => {
          setEditorMode(mode);
          setActiveTab("preview");
        }}
        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          selected ? "bg-white text-brand-600 shadow-sm" : "text-zinc-600 hover:text-irroba-ink"
        }`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </button>
    );
  };

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3 py-2 lg:gap-3 lg:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            if (
              hasUnsavedChanges &&
              !window.confirm("Você tem alterações não salvas. Deseja sair e descartá-las?")
            ) {
              return;
            }
            router.push("/");
          }}
          className="flex items-center gap-1.5 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-brand-200 hover:bg-brand-50/50 hover:text-brand-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar
        </button>
        <IrrobaLogo variant="symbol" theme="light" className="hidden h-7 w-auto xl:block" />
        <div className="hidden min-w-0 md:block">
          <h1 className="truncate font-heading text-sm font-bold text-irroba-ink">{bp.brand.name}</h1>
          <p className="max-w-[16rem] truncate text-[11px] text-zinc-500" title={`${sourceUrl} · Origem: ${detectedPlatform}`}>
            {sourceUrl}
          </p>
        </div>

        <div
          {...editorModeTabs.getTabListProps("Modo do editor")}
          className="flex rounded-xl border border-zinc-200 bg-irroba-surface p-0.5"
        >
          {modeButton("tema", "Tema", Paintbrush)}
          {modeButton("configuracoes", "Configurações", Settings2)}
          {modeButton("html", "Editor HTML", Code2)}
        </div>
      </div>

      {isThemeView && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="studio-page-scope">
            Página
          </label>
          <select
            id="studio-page-scope"
            value={pageScope}
            onChange={(e) => setPageScope(e.target.value as PageScope)}
            className="rounded-xl border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-irroba-ink focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15"
          >
            {PAGES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <div role="group" aria-label="Tamanho da prévia" className="flex items-center gap-0.5 rounded-xl border border-zinc-200 bg-white p-0.5">
            {DEVICES.map(({ id: dev, label, Icon }) => (
              <button
                key={dev}
                type="button"
                aria-pressed={device === dev}
                aria-label={label}
                title={label}
                onClick={() => setDevice(dev)}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold transition ${
                  device === dev ? "bg-irroba-ink text-white" : "text-zinc-600 hover:text-irroba-ink"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden 2xl:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {hasUnsavedChanges && (
          <span className="hidden rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 sm:inline">
            Alterações não salvas
          </span>
        )}

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-heading text-xs font-semibold text-white transition disabled:opacity-60 ${
            hasUnsavedChanges ? "bg-brand-600 hover:bg-brand-700" : "bg-irroba-ink hover:bg-zinc-800"
          }`}
        >
          {savedNotice ? <Check className="h-3.5 w-3.5 text-brand-200" aria-hidden="true" /> : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
          {isSaving ? "Salvando..." : savedNotice ? "Salvo!" : "Salvar"}
        </button>

        <button
          type="button"
          onClick={() => setShareOpen(true)}
          className="hidden items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 font-heading text-xs font-semibold text-brand-700 transition hover:bg-brand-100 lg:flex"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          Compartilhar
        </button>

        <Link
          href={`/preview/${slug}`}
          target="_blank"
          className="hidden items-center gap-1.5 rounded-xl bg-brand-500 px-3.5 py-2 font-heading text-xs font-bold text-white shadow-sm transition hover:bg-brand-600 active:bg-brand-800 lg:flex"
        >
          Ver prévia
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>

        <details ref={moreRef} className="relative" onClick={(e) => {
          if ((e.target as HTMLElement).closest("button, a")) closeMore();
        }}>
          <summary
            aria-label="Mais opções"
            className="flex min-h-[34px] cursor-pointer list-none items-center rounded-xl border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </summary>
          <div className="absolute right-0 z-50 mt-1 flex w-60 flex-col gap-1 rounded-2xl border border-zinc-200 bg-white p-2 shadow-lg">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="rounded-xl px-3 py-2 text-left text-xs font-semibold text-zinc-700 hover:bg-zinc-100 lg:hidden"
            >
              Compartilhar
            </button>
            <Link
              href={`/preview/${slug}`}
              target="_blank"
              className="rounded-xl px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 lg:hidden"
            >
              Ver prévia
            </Link>
            <button
              type="button"
              aria-pressed={activeTab === "compare"}
              onClick={() => setActiveTab(activeTab === "compare" ? "preview" : "compare")}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold hover:bg-zinc-100 ${
                activeTab === "compare" ? "text-brand-700" : "text-zinc-700"
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              Comparar com a loja original
            </button>
            <button
              type="button"
              aria-pressed={activeTab === "export"}
              onClick={() => setActiveTab(activeTab === "export" ? "preview" : "export")}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold hover:bg-zinc-100 ${
                activeTab === "export" ? "text-brand-700" : "text-zinc-700"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              Exportar para Irroba
            </button>
          </div>
        </details>
      </div>
      <Modal open={shareOpen} onClose={() => setShareOpen(false)} title="Compartilhar com o cliente" className="!max-w-lg">
        <SharePanel previewId={id} slug={slug} />
      </Modal>
    </header>
  );
}
