"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  Code2,
  Eye,
  ImagePlus,
  Loader2,
  Monitor,
  Plus,
  RotateCcw,
  Send,
  Smartphone,
  Undo2,
  Upload,
  User,
  WandSparkles,
} from "lucide-react";
import { getDefaultEditorialGalleryHtml, getDefaultEditorialLookbookHtml } from "@/lib/irroba-blocks/compiler";
import { aiDisabledReason } from "@/lib/ai/status";
import type { StoreBlueprint } from "@/lib/types/blueprint";
import { useAiStatus } from "./AiStatusContext";
import { HtmlCodeEditor } from "./HtmlCodeEditor";
import { QUICK_PROMPT_CHIPS, buildSafeIframeSrcDoc, useHtmlAiEditor, type HtmlWidthMode } from "./useHtmlAiEditor";
import type { StudioState } from "./useStudioState";

type ChatMessage = { role: "user" | "ai"; text: string; error?: boolean };

/** Bloco editável nesta aba: seção "Conteúdo HTML" ou HTML avançado da galeria/lookbook. */
interface HtmlBlock {
  key: string;
  label: string;
  title: string;
  html: string;
  rich: boolean;
  widthMode: HtmlWidthMode;
  defaultResetHtml?: string;
  onChange: (next: string) => void;
  onSuggestedTitle?: (title: string) => void;
  onWidthChange?: (width: HtmlWidthMode) => void;
}

function useHtmlBlocks(studio: StudioState): HtmlBlock[] {
  const { bp, updateBp } = studio;
  return useMemo(() => {
    const updateCustom = (id: string, patch: (cs: { html: string; title: string; width: HtmlWidthMode }) => object) =>
      updateBp((prev) => ({
        ...prev,
        sections: {
          ...prev.sections,
          customSections: (prev.sections.customSections ?? []).map((cs) =>
            cs.id === id && cs.kind === "html" ? { ...cs, ...patch(cs) } : cs
          ),
        },
      }));

    const custom: HtmlBlock[] = (bp.sections.customSections ?? []).flatMap((cs) =>
      cs.kind === "html"
        ? [
            {
              key: cs.id,
              label: cs.title || "Conteúdo HTML",
              title: cs.title,
              html: cs.html,
              rich: true,
              widthMode: cs.width,
              onChange: (next: string) => updateCustom(cs.id, () => ({ html: next })),
              onSuggestedTitle: (title: string) => updateCustom(cs.id, () => ({ title })),
              onWidthChange: (width: HtmlWidthMode) => updateCustom(cs.id, () => ({ width })),
            },
          ]
        : []
    );

    const galleryDefault = getDefaultEditorialGalleryHtml(bp);
    const lookbookDefault = getDefaultEditorialLookbookHtml(bp);
    const setBuiltin = (field: "editorialGalleryCustomHtml" | "editorialLookbookCustomHtml", def: string) =>
      (next: string) =>
        updateBp((prev: StoreBlueprint) => ({
          ...prev,
          sections: { ...prev.sections, [field]: next === def || !next.trim() ? undefined : next },
        }));

    return [
      ...custom,
      {
        key: "editorialGallery",
        label: "Galeria editorial (HTML avançado)",
        title: bp.sections.moodSectionTitle,
        html: bp.sections.editorialGalleryCustomHtml ?? galleryDefault,
        rich: false,
        widthMode: "container",
        defaultResetHtml: galleryDefault,
        onChange: setBuiltin("editorialGalleryCustomHtml", galleryDefault),
      },
      {
        key: "editorialLookbook",
        label: "Lookbook (HTML avançado)",
        title: bp.sections.lookbook?.headline || "Lookbook & Manifesto",
        html: bp.sections.editorialLookbookCustomHtml ?? lookbookDefault,
        rich: false,
        widthMode: "container",
        defaultResetHtml: lookbookDefault,
        onChange: setBuiltin("editorialLookbookCustomHtml", lookbookDefault),
      },
    ];
  }, [bp, updateBp]);
}

/** Aba "Editor HTML": chat com a IA, código e prévia do bloco lado a lado. */
export function HtmlEditorScreen({ studio }: { studio: StudioState }) {
  const blocks = useHtmlBlocks(studio);
  const [selectedKey, setSelectedKey] = useState<string>(() => blocks[0]?.key ?? "");
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>({});
  const selectId = useId();
  const block = blocks.find((b) => b.key === selectedKey) ?? blocks[0];

  const addSection = () => {
    const id = studio.addCustomSection("html");
    setSelectedKey(id);
  };

  if (!block) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-white px-3 py-2 lg:px-4">
        <label htmlFor={selectId} className="text-xs font-semibold text-zinc-600">
          Bloco
        </label>
        <select
          id={selectId}
          value={block.key}
          onChange={(e) => setSelectedKey(e.target.value)}
          className="min-w-0 max-w-xs rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-irroba-ink focus:border-brand-500 focus:outline-none"
        >
          {blocks.map((b) => (
            <option key={b.key} value={b.key}>
              {b.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={addSection}
          className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nova seção HTML
        </button>
        <span className="hidden text-[11px] text-zinc-500 md:inline">
          As alterações entram na loja ao clicar em Salvar.
        </span>
      </div>
      <HtmlWorkspace
        key={block.key}
        block={block}
        studio={studio}
        messages={chats[block.key] ?? []}
        onMessage={(msg) => setChats((prev) => ({ ...prev, [block.key]: [...(prev[block.key] ?? []), msg] }))}
      />
    </div>
  );
}

function HtmlWorkspace({
  block,
  studio,
  messages,
  onMessage,
}: {
  block: HtmlBlock;
  studio: StudioState;
  messages: ChatMessage[];
  onMessage: (msg: ChatMessage) => void;
}) {
  const { bp, id: previewId } = studio;
  const textReason = aiDisabledReason(useAiStatus(), "text");
  const [prompt, setPrompt] = useState("");
  const [refineExisting, setRefineExisting] = useState(true);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [pane, setPane] = useState<"code" | "preview">("code");
  const [showImages, setShowImages] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const codeId = useId();
  const promptId = useId();
  const html = block.html;

  const editor = useHtmlAiEditor({
    previewId,
    html,
    onChange: block.onChange,
    sectionTitle: block.title,
    onSuggestedTitle: block.onSuggestedTitle,
    widthMode: block.widthMode,
    bp,
    rich: block.rich,
  });

  // A prévia acompanha a digitação sem travar o editor
  const deferredHtml = useDeferredValue(html);
  const srcDoc = useMemo(
    () => buildSafeIframeSrcDoc(deferredHtml, bp, block.widthMode, block.rich),
    [deferredHtml, bp, block.widthMode, block.rich]
  );

  useEffect(() => {
    chatEndRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, editor.loading]);

  const send = async (text: string, preferred?: "generate" | "refine") => {
    const clean = text.trim();
    if (!clean || editor.loading) return;
    const mode = preferred === "refine" || (preferred !== "generate" && html.trim() && refineExisting) ? "refine" : "generate";
    onMessage({ role: "user", text: clean });
    setPrompt("");
    const result = await editor.runAiGeneration(clean, mode);
    onMessage(result.ok ? { role: "ai", text: result.summary } : { role: "ai", text: result.error, error: true });
  };

  const toolButton =
    "inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50";

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,45%)_minmax(0,1fr)] overflow-hidden lg:grid-rows-1 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[340px_minmax(0,1fr)_minmax(0,1fr)]">
      {/* Chat com a IA */}
      <section aria-label="Chat com a IA" className="flex min-h-0 flex-col border-b border-zinc-200 bg-white lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-1.5 border-b border-zinc-200 px-3 py-2 text-xs font-semibold text-irroba-ink">
          <Bot className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          Chat com a IA
        </div>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
          {messages.length === 0 && (
            <div className="space-y-2">
              <p className="text-xs text-zinc-600">
                Descreva o bloco que você quer criar ou o ajuste no código atual. A IA usa as cores e fontes da loja.
              </p>
              <div className="flex flex-wrap gap-1">
                {QUICK_PROMPT_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    disabled={editor.loading || Boolean(textReason)}
                    onClick={() => void send(chip.prompt, chip.preferredMode)}
                    className="rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                  m.role === "user" ? "bg-zinc-200 text-zinc-700" : "bg-emerald-100 text-emerald-700"
                }`}
                aria-hidden="true"
              >
                {m.role === "user" ? <User className="h-3.5 w-3.5" /> : <Bot className="h-3.5 w-3.5" />}
              </span>
              <p
                className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-3 py-2 text-xs ${
                  m.role === "user"
                    ? "bg-irroba-ink text-white"
                    : m.error
                      ? "border border-rose-200 bg-rose-50 text-rose-700"
                      : "border border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                <span className="sr-only">{m.role === "user" ? "Você: " : "IA: "}</span>
                {m.text}
              </p>
            </div>
          ))}
          {editor.loading && (
            <p className="flex items-center gap-1.5 text-xs text-zinc-500" role="status">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> Gerando o HTML...
            </p>
          )}
          <div ref={chatEndRef} />
        </div>
        <form
          className="space-y-2 border-t border-zinc-200 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send(prompt);
          }}
        >
          <label htmlFor={promptId} className="sr-only">
            Mensagem para a IA
          </label>
          <textarea
            id={promptId}
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(prompt);
              }
            }}
            placeholder="Ex.: Crie 3 cards de diferenciais com ícones e animação ao rolar a página..."
            className="w-full resize-none rounded-lg border border-zinc-200 px-2.5 py-2 text-xs text-zinc-800 outline-none focus:border-emerald-500"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-700">
              <input
                type="checkbox"
                checked={refineExisting}
                onChange={(e) => setRefineExisting(e.target.checked)}
                className="rounded border-zinc-300 text-emerald-600"
              />
              Refinar o código atual
            </label>
            <button
              type="submit"
              disabled={editor.loading || Boolean(textReason) || prompt.trim().length < 3}
              title={textReason ?? "Enter envia, Shift+Enter quebra a linha"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {editor.loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Enviar
            </button>
          </div>
          {textReason && (
            <p className="text-[11px] text-zinc-600">
              {textReason}{" "}
              <Link href="/conta/ia" className="font-semibold underline">
                Minha IA
              </Link>
            </p>
          )}
        </form>
      </section>

      {/* Alternância Código/Prévia abaixo de 1280px (acima, as duas colunas aparecem juntas) */}
      <div className="flex min-h-0 flex-col xl:contents">
        <div role="group" aria-label="Painel" className="grid grid-cols-2 border-b border-zinc-200 bg-white text-xs font-semibold xl:hidden">
          {(["code", "preview"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={pane === p}
              onClick={() => setPane(p)}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 ${
                pane === p ? "border-b-2 border-brand-500 text-brand-600" : "text-zinc-500"
              }`}
            >
              {p === "code" ? <Code2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
              {p === "code" ? "Código" : "Prévia"}
            </button>
          ))}
        </div>

        {/* Código */}
        <section
          aria-label="Código"
          className={`${pane === "code" ? "flex" : "hidden"} min-h-0 flex-1 flex-col gap-2 bg-zinc-50 p-3 xl:flex xl:border-r xl:border-zinc-200`}
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <label htmlFor={codeId} className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              {block.rich ? "HTML, CSS e JS" : "HTML inline"}
            </label>
            <div className="flex flex-wrap items-center gap-1">
              {editor.undoStack.length > 0 && (
                <button type="button" onClick={editor.handleUndo} className={toolButton} title="Desfazer última alteração">
                  <Undo2 className="h-3 w-3" aria-hidden="true" />
                  Desfazer
                </button>
              )}
              <button
                type="button"
                disabled={editor.formatting || !html.trim()}
                onClick={() => void editor.handleFormat()}
                className={toolButton}
                title="Indentar o código: uma tag por linha, CSS e JS organizados"
              >
                {editor.formatting ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <WandSparkles className="h-3 w-3" aria-hidden="true" />
                )}
                Formatar código
              </button>
              <button type="button" onClick={() => setShowImages((v) => !v)} className={toolButton} aria-pressed={showImages}>
                <ImagePlus className="h-3 w-3" aria-hidden="true" />
                Imagem da loja
              </button>
              <button
                type="button"
                disabled={editor.uploadingImg}
                onClick={() => fileInputRef.current?.click()}
                className={toolButton}
              >
                {editor.uploadingImg ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3 w-3" aria-hidden="true" />
                )}
                Upload
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void editor.handleUploadImage(file);
                }}
              />
              {block.defaultResetHtml !== undefined && (
                <button
                  type="button"
                  onClick={() => editor.resetTo(block.defaultResetHtml!, "HTML padrão restaurado.")}
                  className={toolButton}
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Restaurar padrão
                </button>
              )}
            </div>
          </div>

          {showImages && (
            <div className="rounded-lg border border-zinc-200 bg-white p-2">
              {editor.storeImagePool.length === 0 ? (
                <p className="text-[11px] text-zinc-500">Nenhuma imagem da loja encontrada.</p>
              ) : (
                <div className="grid max-h-28 grid-cols-6 gap-1.5 overflow-y-auto">
                  {editor.storeImagePool.map((img) => (
                    <button
                      key={img.url}
                      type="button"
                      onClick={() => {
                        editor.insertImageSnippet(img.url, img.label);
                        setShowImages(false);
                      }}
                      className="aspect-square overflow-hidden rounded border border-zinc-200 hover:border-emerald-500"
                      title={`Inserir: ${img.label}`}
                    >
                      <img src={img.url} alt={img.label} className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <HtmlCodeEditor id={codeId} value={html} onChange={block.onChange} className="min-h-0 flex-1" />

          {(editor.aiSummary || editor.errorMsg || editor.warnings.length > 0) && (
            <div className="space-y-1">
              {editor.errorMsg && (
                <p className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">{editor.errorMsg}</p>
              )}
              {!editor.errorMsg && editor.aiSummary && (
                <p className="rounded-md border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] text-emerald-800" role="status">
                  {editor.aiSummary}
                </p>
              )}
              {editor.warnings.map((w, i) => (
                <p key={i} className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                  {w}
                </p>
              ))}
            </div>
          )}
        </section>

        {/* Prévia */}
        <section
          aria-label="Prévia do bloco"
          className={`${pane === "preview" ? "flex" : "hidden"} min-h-0 flex-1 flex-col gap-2 bg-zinc-100 p-3 xl:flex`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
              Prévia ({viewport === "desktop" ? "100%" : "390px"})
            </span>
            <div className="flex items-center gap-2">
              {block.onWidthChange && (
                <select
                  aria-label="Largura na página"
                  value={block.widthMode}
                  onChange={(e) => block.onWidthChange?.(e.target.value as HtmlWidthMode)}
                  className="rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700"
                >
                  <option value="container">Padrão do site (1280px)</option>
                  <option value="full">Largura total</option>
                </select>
              )}
              <div role="group" aria-label="Tamanho da prévia" className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5">
                {(["desktop", "mobile"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={viewport === v}
                    onClick={() => setViewport(v)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                      viewport === v ? "bg-irroba-ink text-white" : "text-zinc-600"
                    }`}
                  >
                    {v === "desktop" ? <Monitor className="h-3.5 w-3.5" aria-hidden="true" /> : <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />}
                    {v === "desktop" ? "Desktop" : "Mobile"}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 justify-center overflow-auto rounded-lg border border-zinc-200 bg-white">
            <iframe
              srcDoc={srcDoc}
              sandbox={block.rich ? "allow-scripts" : ""}
              title="Prévia do bloco HTML"
              style={{ width: viewport === "mobile" ? "390px" : "100%" }}
              className="h-full border-0"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
