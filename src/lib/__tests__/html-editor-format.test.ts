import { describe, expect, it } from "vitest";
import { formatHtml } from "@/lib/irroba-blocks/format-html";
import { highlightHtml } from "@/lib/irroba-blocks/highlight-html";
import { compileRichHtmlBlock } from "@/lib/irroba-blocks/rich-html";
import { sanitizeCustomHtmlBlock } from "@/lib/irroba-blocks/sanitize";

const MINIFIED = `<style>.c{display:flex;gap:16px}.c div{opacity:0;transition:opacity .4s}.c div.v{opacity:1}</style><section class="c"><div><h3>Título</h3><p>Texto <b>forte</b> aqui</p></div><div><a href="#x" style="color:#fff;background:#111;padding:8px 16px">Ver</a></div></section><script>root.querySelectorAll('.c div').forEach(function(el){el.classList.add('v')})</script>`;

const textOf = (html: string) =>
  sanitizeCustomHtmlBlock(html)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("formatação do editor HTML", () => {
  it("indenta HTML, CSS e JS em várias linhas", async () => {
    const out = await formatHtml(MINIFIED);
    expect(out.split("\n").length).toBeGreaterThan(15);
    expect(out).toMatch(/\n +display: flex;/);
    expect(out).toMatch(/\n\s+<h3>Título<\/h3>/);
    expect(out).toContain("forEach(function (el)");
  });

  it("preserva o conteúdo e continua compilando a seção rica", async () => {
    const out = await formatHtml(MINIFIED);
    expect(textOf(out)).toBe(textOf(MINIFIED));
    const compiled = compileRichHtmlBlock(out, "s1");
    expect(compiled).toContain("#s1 .c");
    expect(compiled).toContain("(function(root){try{");
  });

  it("é idempotente e devolve o original em HTML vazio", async () => {
    const once = await formatHtml(MINIFIED);
    expect(await formatHtml(once)).toBe(once);
    expect(await formatHtml("  ")).toBe("  ");
  });
});

describe("realce de sintaxe do editor HTML", () => {
  it("escapa o código e marca tags, atributos, CSS e JS", () => {
    const out = highlightHtml(MINIFIED);
    expect(out).not.toMatch(/<(?!\/?span)/);
    expect(out).toContain('<span class="hl-tag">section</span>');
    expect(out).toContain('<span class="hl-attr">href</span>');
    expect(out).toContain('<span class="hl-value">&quot;#x&quot;</span>'.replace(/&quot;/g, '"'));
    expect(out).toContain('<span class="hl-attr">display</span>');
    expect(out).toContain('<span class="hl-keyword">function</span>');
  });

  it("não perde texto: sem as marcações, volta ao código original", () => {
    const decode = (s: string) =>
      s
        .replace(/<\/?span[^>]*>/g, "")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");
    for (const src of [
      MINIFIED,
      "<p>a < b & c</p><!-- nota --><br/>",
      '<div class="x',
      "<script>const a = '</div>'",
    ]) {
      expect(decode(highlightHtml(src))).toBe(src);
    }
  });
});
