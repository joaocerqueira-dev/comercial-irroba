import { describe, expect, it } from "vitest";
import { sanitizeCustomHtmlBlock, validateCustomHtmlBlock } from "@/lib/irroba-blocks/sanitize";
import { inferPrefix, isValidPrefix, sanitizeScopedCss, storePrefix } from "@/lib/irroba-blocks/scoped-css";
import { renderCustomSectionHtml } from "@/lib/irroba-blocks/compiler/sections/custom";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { makeSampleExtracted } from "./fixtures";

const css = (s: string, prefix = "gf") => sanitizeScopedCss(s, prefix).css;

describe("sanitizeScopedCss: aceita", () => {
  it.each([
    [".gf-a{color:red}", ".gf-a{color:red}"],
    [".gf-a:hover .x > img, .gf-b::after{content:\"\\201C\";opacity:0}", '.gf-a:hover .x > img,.gf-b::after{content:"\\201C";opacity:0}'],
    ["@media (max-width:600px){.gf-a{display:none!important}}", "@media (max-width:600px){.gf-a{display:none!important}}"],
    ["@media (prefers-reduced-motion:reduce){.gf-a{animation:none}}", "@media (prefers-reduced-motion:reduce){.gf-a{animation:none}}"],
    ["@keyframes gf-x{from{opacity:0}50%{opacity:.5}to{opacity:1}}", "@keyframes gf-x{from{opacity:0}50%{opacity:.5}to{opacity:1}}"],
    [".gf-a{background:url(https://cdn.loja.com/a.jpg)}", ".gf-a{background:url(https://cdn.loja.com/a.jpg)}"],
    [".gf-a{background:url('/api/captures/a-1.png')}", ".gf-a{background:url('/api/captures/a-1.png')}"],
    [".gf-a{--n:2;color:var(--primary-foreground)}", ".gf-a{--n:2;color:var(--primary-foreground)}"],
  ])("%s", (input, out) => {
    expect(css(input)).toBe(out);
    expect(css(out)).toBe(out);
  });

  it("@import só do Google Fonts, sempre no começo", () => {
    const url = "https://fonts.googleapis.com/css2?family=Archivo+Black&family=Inter:wght@400;700&display=swap";
    expect(css(`.gf-a{color:red}@import url('${url}');`)).toBe(`@import url("${url}");.gf-a{color:red}`);
    expect(css(`@import "https://evil.com/x.css";.gf-a{color:red}`)).toBe(".gf-a{color:red}");
    expect(css(`@import url(https://fonts.googleapis.com.evil.com/css2?family=A);`)).toBe("");
  });
});

describe("sanitizeScopedCss: recusa", () => {
  it.each([
    ["body{display:none}"],
    [":root{--primary-background:red}"],
    ["*{color:red}"],
    ["#x{color:red}"],
    ["html:has(.gf-a){color:red}"],
    [".container .gf-a{color:red}"],
    [".gfx-a{color:red}"],
    [".gf-{color:red}"],
    [".gf-a{position:fixed}"],
    [".gf-a{position:var(--p)}"],
    [".gf-a{posi\\74ion:fixed}"],
    [".gf-a{position:fi\\78 ed}"],
    [".gf-a{background:url(javascript:alert(1))}"],
    [".gf-a{background:url(data:text/html,x)}"],
    [".gf-a{background:u\\72l(http://x)}"],
    [".gf-a{background:image-set(\"http://x\" 1x)}"],
    [".gf-a{width:expression(alert(1))}"],
    [".gf-a{behavior:url(x.htc)}"],
    ["@font-face{font-family:x;src:url(https://x/y.woff)}"],
    ["@keyframes spin{to{opacity:1}}"],
    ["@property --x{syntax:'*';inherits:false}"],
    ["@media all{body{display:none}}"],
    [".gf-a{body &{display:none}}"],
    [".gf-a{"],
  ])("%s", (input) => {
    const r = sanitizeScopedCss(input, "gf");
    expect(r.css).toBe("");
    expect(r.problems.length).toBeGreaterThan(0);
  });

  it("mantém o seletor bom e tira só o ruim", () => {
    expect(css(".gf-a, body{color:red}")).toBe(".gf-a{color:red}");
  });

  it("não deixa comentário nem fechamento de tag passar", () => {
    const out = css(".gf-a{color:red/*</style><script>*/}.gf-b{content:\"</style><img onerror=x>\"}");
    expect(out).not.toMatch(/<|\/\*/);
  });
});

describe("prefixo", () => {
  it("vem do nome da loja e nunca é um reservado do tema", () => {
    expect(storePrefix("Gato Feliz")).toBe("gf");
    expect(storePrefix("Zeyke")).toBe("ze");
    expect(storePrefix("Ágata 9")).toBe("a9");
    for (const n of ["", "9", "É", "J S", "Irmãos Reis Bahia", "日本", "3 Irmãos"]) expect(isValidPrefix(storePrefix(n))).toBe(true);
    expect(isValidPrefix("product")).toBe(false);
  });
  it("é deduzido do primeiro seletor válido; classe do tema não vira prefixo", () => {
    expect(inferPrefix(".product-card{color:red}.ab-x{color:red}")).toBe("ab");
    expect(sanitizeScopedCss(".product-card{display:none}").css).toBe("");
  });
});

describe("sanitizeCustomHtmlBlock com <style>", () => {
  it("junta os estilos num só no topo e é idempotente", () => {
    const html = '<style>.gf-a{color:red}</style><p class="gf-a" onclick="x()">oi</p><style>.gf-b{top:0}</style><script>1</script>';
    const out = sanitizeCustomHtmlBlock(html, { prefix: "gf" });
    expect(out).toBe('<style>.gf-a{color:red}.gf-b{top:0}</style>\n<p class="gf-a">oi</p>');
    expect(sanitizeCustomHtmlBlock(out, { prefix: "gf" })).toBe(out);
  });

  it("remove <style> dentro de SVG e o que tenta sair do bloco", () => {
    const out = sanitizeCustomHtmlBlock("<svg><style><img src=x onerror=alert(1)></style><circle/></svg><style>body{display:none}</style>");
    expect(out).not.toMatch(/onerror|<style|body/);
  });

  it("avisa o que será removido", () => {
    expect(validateCustomHtmlBlock("<style>.gf-a{color:red}</style>")).toEqual([]);
    expect(validateCustomHtmlBlock("<style>.gf-a{color:red}h2{color:red}</style>").join()).toContain("comece por .gf-");
  });

  it("no preview, o bloco com CSS fica isolado; o sem CSS não muda", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const base = { id: "h1", kind: "html" as const, title: "t", width: "full" as const };
    expect(renderCustomSectionHtml({ ...base, html: "<style>.gf-a{top:0}</style><p>a</p>" }, bp, new Map(), [])).toContain("isolation:isolate");
    expect(renderCustomSectionHtml({ ...base, html: "<p>a</p>" }, bp, new Map(), [])).not.toContain("isolation");
  });
});
