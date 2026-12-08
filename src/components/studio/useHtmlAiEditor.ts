"use client";

import { useMemo, useState } from "react";
import {
  escapeHtml,
  sanitizeCssColor,
  sanitizeCustomHtmlBlock,
  sanitizeFontName,
  validateSunEditorHtml,
} from "@/lib/irroba-blocks/sanitize";
import { compileRichHtmlBlock } from "@/lib/irroba-blocks/rich-html";
import { formatHtml } from "@/lib/irroba-blocks/format-html";
import type { StoreBlueprint } from "@/lib/types/blueprint";

export type HtmlWidthMode = "container" | "full";

export const QUICK_PROMPT_CHIPS: Array<{ label: string; prompt: string; preferredMode?: "generate" | "refine" }> = [
  {
    label: "Grade 3 cards",
    prompt:
      "Crie uma grade responsiva com 3 cards elegantes usando as cores e fontes da marca, com destaque visual, título curto e descrição persuasiva em cada card.",
    preferredMode: "generate",
  },
  {
    label: "Bloco institucional",
    prompt:
      "Crie um bloco institucional contando a essência e os diferenciais da marca com título editorial, parágrafo objetivo e botão de ação com alto contraste.",
    preferredMode: "generate",
  },
  {
    label: "Tabela comparativa",
    prompt:
      "Crie uma tabela comparativa limpa e responsiva destacando os benefícios e diferenciais da loja em comparação ao padrão do mercado.",
    preferredMode: "generate",
  },
  {
    label: "FAQ acordeão",
    prompt:
      "Crie uma seção de Perguntas Frequentes (FAQ) usando tags HTML nativas <details> e <summary> estilizadas inline com as cores da loja.",
    preferredMode: "generate",
  },
  {
    label: "Melhorar responsividade",
    prompt:
      "Refine o HTML atual preservando textos e imagens, garantindo excelente visualização no celular com flex-wrap, max-width: 100% e espaçamentos confortáveis.",
    preferredMode: "refine",
  },
  {
    label: "Ajustar contraste",
    prompt:
      "Ajuste o contraste de cores, fundos e botões do HTML atual mantendo a identidade visual da loja para facilitar a leitura e aumentar conversão.",
    preferredMode: "refine",
  },
];

/** Documento da prévia isolada do bloco (iframe sandbox; scripts só na seção rica). */
export function buildSafeIframeSrcDoc(
  rawHtml: string,
  bp: StoreBlueprint,
  widthMode: HtmlWidthMode,
  rich: boolean
): string {
  const cleanHtml = rich
    ? `<div id="irb-preview">${compileRichHtmlBlock(rawHtml, "irb-preview")}</div>`
    : sanitizeCustomHtmlBlock(rawHtml);
  const bg = sanitizeCssColor(bp.theme.bodyBackground, "#FFFFFF");
  const fg = sanitizeCssColor(bp.theme.bodyForeground, "#111827");
  const bodyFont = escapeHtml(sanitizeFontName(bp.theme.bodyFont, "sans-serif"));
  const innerStyle =
    widthMode === "container"
      ? "max-width:1280px;margin:0 auto;padding:12px 16px;"
      : "width:100%;margin:0;padding:0;";

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: ${bg}; color: ${fg}; font-family: '${bodyFont}', system-ui, -apple-system, sans-serif; }
  img { max-width: 100%; height: auto; }
</style>
</head>
<body>
  <div style="${innerStyle}">${cleanHtml || '<p style="opacity:.6;font-size:13px;padding:16px;">Bloco HTML vazio.</p>'}</div>
</body>
</html>`;
}

export interface HtmlAiEditorOptions {
  previewId: string;
  html: string;
  onChange: (nextHtml: string) => void;
  sectionTitle?: string;
  onSuggestedTitle?: (title: string) => void;
  widthMode: HtmlWidthMode;
  bp: StoreBlueprint;
  rich: boolean;
}

export type AiRunResult = { ok: true; summary: string } | { ok: false; error: string };

/** Estado e ações do editor HTML com IA, compartilhados pelo painel lateral e pela aba Editor HTML. */
export function useHtmlAiEditor({
  previewId,
  html,
  onChange,
  sectionTitle,
  onSuggestedTitle,
  widthMode,
  bp,
  rich,
}: HtmlAiEditorOptions) {
  const [loading, setLoading] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);

  const warnings = useMemo(() => validateSunEditorHtml(html, rich), [html, rich]);

  const storeImagePool = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ url: string; label: string }> = [];
    const push = (url: string | undefined, lbl: string) => {
      if (!url || seen.has(url)) return;
      if (url.startsWith("/api/captures/") || /^https?:\/\//i.test(url)) {
        seen.add(url);
        items.push({ url, label: lbl });
      }
    };
    push(bp.sections.hero.imageUrl, "Hero Principal");
    bp.sections.heroSlides.forEach((s, i) => push(s.imageUrl, s.headline || `Slide ${i + 1}`));
    push(bp.sections.secondaryBanner?.imageUrl, bp.sections.secondaryBanner?.headline || "Banner Secundário");
    bp.sections.moodBanners.forEach((m, i) => push(m.imageUrl, m.title || `Galeria ${i + 1}`));
    bp.products.slice(0, 8).forEach((p) => push(p.imageUrl, p.title));
    return items.slice(0, 14);
  }, [
    bp.sections.hero.imageUrl,
    bp.sections.heroSlides,
    bp.sections.secondaryBanner,
    bp.sections.moodBanners,
    bp.products,
  ]);

  const pushUndo = (prevHtml: string) => {
    setUndoStack((prev) => [...prev.slice(-9), prevHtml]);
  };

  const handleUndo = () => {
    // onChange fora do updater: ele atualiza o estado do Studio (setState durante render)
    if (undoStack.length === 0) return;
    onChange(undoStack[undoStack.length - 1]);
    setUndoStack(undoStack.slice(0, -1));
    setAiSummary("Alteração anterior restaurada.");
    setErrorMsg(null);
  };

  /** Gera ou refina o HTML; devolve o resumo da IA (ou o erro) para quem quiser registrar no chat. */
  const runAiGeneration = async (rawPrompt: string, overrideMode?: "generate" | "refine"): Promise<AiRunResult> => {
    const cleanPrompt = rawPrompt.trim();
    if (cleanPrompt.length < 3) {
      const error = "Descreva o que você deseja gerar ou ajustar (mínimo 3 caracteres).";
      setErrorMsg(error);
      return { ok: false, error };
    }

    const mode: "generate" | "refine" = overrideMode ?? (html.trim() ? "refine" : "generate");

    setLoading(true);
    setErrorMsg(null);
    setAiSummary(null);

    try {
      const res = await fetch(`/api/previews/${previewId}/ai-html`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: cleanPrompt,
          currentHtml: mode === "refine" && html.trim() ? html : undefined,
          sectionTitle,
          widthMode,
          mode,
          rich,
          themeOverride: {
            primary: bp.theme.primaryBackground,
            secondary: bp.theme.secondaryBackground,
            background: bp.theme.bodyBackground,
            foreground: bp.theme.bodyForeground,
            headingFont: bp.theme.headingFont,
            bodyFont: bp.theme.bodyFont,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Falha ao gerar HTML com IA.");
      }

      pushUndo(html);
      onChange(await formatHtml(String(data.html || "")));
      const summary = data.summary ? String(data.summary) : "HTML atualizado.";
      setAiSummary(summary);
      if (data.suggestedTitle && onSuggestedTitle) {
        onSuggestedTitle(String(data.suggestedTitle));
      }
      return { ok: true, summary };
    } catch (err) {
      const error = err instanceof Error ? err.message : "Erro ao gerar conteúdo HTML.";
      setErrorMsg(error);
      return { ok: false, error };
    } finally {
      setLoading(false);
    }
  };

  const handleFormat = async () => {
    if (!html.trim()) return;
    setFormatting(true);
    try {
      const formatted = await formatHtml(html);
      if (formatted === html) {
        setAiSummary("O código já está formatado.");
      } else {
        pushUndo(html);
        onChange(formatted);
        setAiSummary("Código formatado.");
      }
      setErrorMsg(null);
    } finally {
      setFormatting(false);
    }
  };

  const resetTo = (nextHtml: string, message: string) => {
    pushUndo(html);
    onChange(nextHtml);
    setAiSummary(message);
  };

  const insertImageSnippet = (imageUrl: string, altText = sectionTitle || bp.brand.name) => {
    const cleanSnippet = `\n<div style="margin:16px 0;text-align:center;"><img src="${imageUrl.replace(/"/g, "&quot;")}" alt="${escapeHtml(altText)}" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;" /></div>\n`;
    pushUndo(html);
    onChange(`${html.trimEnd()}${cleanSnippet}`);
    setAiSummary("Imagem inserida no HTML.");
  };

  const handleUploadImage = async (file: File) => {
    setUploadingImg(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/previews/${previewId}/upload-image`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.imageUrl) {
        throw new Error(data?.error || "Erro ao enviar imagem.");
      }
      insertImageSnippet(String(data.imageUrl), file.name.replace(/\.[^.]+$/, ""));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro no upload da imagem.");
    } finally {
      setUploadingImg(false);
    }
  };

  return {
    loading,
    uploadingImg,
    formatting,
    errorMsg,
    setErrorMsg,
    aiSummary,
    setAiSummary,
    undoStack,
    warnings,
    storeImagePool,
    handleUndo,
    runAiGeneration,
    handleFormat,
    resetTo,
    insertImageSnippet,
    handleUploadImage,
  };
}
