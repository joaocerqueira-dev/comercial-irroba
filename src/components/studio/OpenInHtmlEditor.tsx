"use client";

import { createContext, useContext } from "react";
import { Code2 } from "lucide-react";

/** Abre a aba "Editor HTML" já no bloco indicado (fornecido pelo StudioClient). */
export const OpenHtmlEditorContext = createContext<((blockKey: string) => void) | null>(null);

/** Atalho do painel lateral para editar o HTML do bloco na aba Editor HTML. */
export function OpenInHtmlEditorButton({ blockKey, customized }: { blockKey: string; customized?: boolean }) {
  const open = useContext(OpenHtmlEditorContext);
  return (
    <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-2.5">
      <p className="text-[11px] text-emerald-900">
        O código, o chat com a IA e a prévia deste bloco ficam na aba Editor HTML
        {customized ? " (HTML personalizado)" : ""}.
      </p>
      <button
        type="button"
        disabled={!open}
        onClick={() => open?.(blockKey)}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
        Abrir no Editor HTML
      </button>
    </div>
  );
}
