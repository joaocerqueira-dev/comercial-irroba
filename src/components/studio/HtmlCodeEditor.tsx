"use client";

import { useMemo, useRef } from "react";
import { highlightHtml } from "@/lib/irroba-blocks/highlight-html";

/**
 * Editor de código HTML com realce de sintaxe e números de linha.
 * Textarea transparente sobre um <pre> realçado (mesma fonte/medidas), sem quebra automática de linha.
 */
export function HtmlCodeEditor({
  value,
  onChange,
  placeholder,
  className = "",
  id,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
  /** id do textarea, para um <label htmlFor> externo. */
  id?: string;
}) {
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  // "\n " final: a última linha vazia do textarea também ocupa altura no <pre>
  const highlighted = useMemo(() => `${highlightHtml(value)}\n `, [value]);
  const lineCount = useMemo(() => value.split("\n").length, [value]);

  const syncScroll = (el: HTMLTextAreaElement) => {
    if (preRef.current) {
      preRef.current.scrollTop = el.scrollTop;
      preRef.current.scrollLeft = el.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = el.scrollTop;
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Tab" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    // insertText mantém o Ctrl+Z nativo do textarea
    if (!document.execCommand("insertText", false, "  ")) {
      const el = e.currentTarget;
      const { selectionStart: s, selectionEnd: f } = el;
      onChange(`${value.slice(0, s)}  ${value.slice(f)}`);
      requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
    }
  };

  const metrics = "m-0 p-2.5 font-mono text-[12px] leading-[1.6] [tab-size:2]";

  return (
    <div
      className={`irb-code flex overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950 focus-within:border-emerald-500 ${className}`}
    >
      <div
        ref={gutterRef}
        aria-hidden
        className={`${metrics} select-none overflow-hidden border-r border-zinc-800 pr-2 text-right text-zinc-600`}
      >
        {Array.from({ length: lineCount }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
        <div>&nbsp;</div>
      </div>
      <div className="relative min-w-0 flex-1">
        <pre
          ref={preRef}
          aria-hidden
          className={`${metrics} pointer-events-none absolute inset-0 overflow-hidden whitespace-pre text-zinc-100`}
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={(e) => syncScroll(e.currentTarget)}
          onKeyDown={onKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          wrap="off"
          id={id}
          placeholder={placeholder}
          className={`${metrics} absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent text-transparent caret-emerald-300 outline-none placeholder:text-zinc-600 selection:bg-emerald-400/30 selection:text-transparent`}
        />
      </div>
      <style>{`
        .irb-code .hl-tag{color:#7dd3fc}
        .irb-code .hl-attr{color:#fcd34d}
        .irb-code .hl-value{color:#6ee7b7}
        .irb-code .hl-punct{color:#71717a}
        .irb-code .hl-comment{color:#71717a;font-style:italic}
        .irb-code .hl-keyword{color:#c4b5fd}
        .irb-code .hl-number{color:#fdba74}
      `}</style>
    </div>
  );
}
