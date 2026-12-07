import { describe, expect, it } from "vitest";
import {
  compileRichHtmlBlock,
  hidesContentWithoutScript,
  sanitizeRichHtmlBlock,
  scopeCss,
} from "@/lib/irroba-blocks/rich-html";
import { validateSunEditorHtml } from "@/lib/irroba-blocks/sanitize";

describe("sanitizeRichHtmlBlock", () => {
  it("mantém <style>, <script> inline e onclick", () => {
    const out = sanitizeRichHtmlBlock(
      `<style>.a{color:red}</style><button onclick="go()">x</button><script>console.log(1)</script>`
    );
    expect(out).toContain("<style>.a{color:red}</style>");
    expect(out).toContain('onclick="go()"');
    expect(out).toContain("<script>console.log(1)</script>");
  });

  it("remove script externo, iframe, form, input e srcdoc", () => {
    const out = sanitizeRichHtmlBlock(
      `<script src="https://x/y.js"></script><iframe src="https://e"></iframe><form><input name="q"></form><div srcdoc="x">ok</div>`
    );
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<iframe");
    expect(out).not.toContain("<form");
    expect(out).not.toContain("<input");
    expect(out).not.toContain("srcdoc");
    expect(out).toContain("ok");
  });

  it("neutraliza href javascript:", () => {
    expect(sanitizeRichHtmlBlock(`<a href="javascript:alert(1)">x</a>`)).toContain('href="#"');
  });
});

describe("scopeCss", () => {
  it("prefixa seletores e troca :root/body pelo id, inclusive dentro de @media", () => {
    const out = scopeCss(
      ".a{color:red} :root{--x:1} body{margin:0} @media (max-width:768px){.b{display:none}}",
      "s1"
    );
    expect(out).toContain("#s1 .a");
    expect(out).toMatch(/#s1\s*\{\s*--x:\s*1/);
    expect(out).toMatch(/#s1\s*\{\s*margin:\s*0/);
    expect(out).toContain("@media (max-width:768px)");
    expect(out).toContain("#s1 .b");
    expect(out).not.toMatch(/(^|[\s}])body\s*\{/);
  });

  it("renomeia @keyframes com sufixo do id em animation e animation-name", () => {
    const out = scopeCss(
      "@keyframes fade{from{opacity:0}to{opacity:1}} .a{animation:fade 1s ease} .b{animation-name:fade}",
      "s1"
    );
    expect(out).toContain("@keyframes fade-s1");
    expect(out).toContain("animation:fade-s1 1s ease");
    expect(out).toContain("animation-name:fade-s1");
    expect(out).not.toContain("#s1 from");
  });

  it("keyframes iguais em seções diferentes não colidem", () => {
    const a = scopeCss("@keyframes f{to{opacity:1}}", "s1");
    const b = scopeCss("@keyframes f{to{opacity:1}}", "s2");
    expect(a).toContain("@keyframes f-s1");
    expect(b).toContain("@keyframes f-s2");
  });

  it("remove @import, position:fixed e url(data:) mantendo o resto", () => {
    const out = scopeCss(
      "@import url(x.css); .a{position:fixed;color:red;background:url(data:image/png;base64,AAA)}",
      "s1"
    );
    expect(out).not.toContain("@import");
    expect(out).not.toContain("position");
    expect(out).not.toContain("data:");
    expect(out).toContain("color:red");
  });

  it("escapa id com caracteres especiais", () => {
    expect(scopeCss(".a{color:red}", 'a"b c.d')).toContain('#a\\"b\\ c\\.d .a');
  });

  it("não deixa o CSS fechar a tag style", () => {
    expect(scopeCss('.a{content:"</style><script>x</script>"}', "s1")).not.toContain("</style");
  });
});

describe("compileRichHtmlBlock", () => {
  it("envolve scripts num IIFE com root e try/catch", () => {
    const out = compileRichHtmlBlock(`<div>x</div><script>root.dataset.ok="1"</script>`, "s1");
    expect(out).toContain("(function(root){try{");
    expect(out).toContain('document.getElementById("s1")');
    expect(out).toContain('root.dataset.ok="1"');
    expect(out).toContain('console.warn("[irb-html]"');
  });

  it("não deixa o script fechar a tag antes da hora", () => {
    const out = compileRichHtmlBlock(`<script>var s="</script><b>x</b>";</script>`, "s1");
    expect(out.match(/<\/script>/g)?.length).toBe(1);
  });

  it("escopa o CSS do <style>", () => {
    expect(compileRichHtmlBlock(`<style>.a{color:red}</style><p class="a">x</p>`, "s1")).toContain("#s1 .a");
  });

  it("HTML sem style/script sai igual", () => {
    expect(compileRichHtmlBlock(`<p>oi</p>`, "s1")).toBe("<p>oi</p>");
  });

  it("vazio retorna string vazia", () => {
    expect(compileRichHtmlBlock("", "s1")).toBe("");
    expect(compileRichHtmlBlock(null, "s1")).toBe("");
  });
});

describe("validateSunEditorHtml no modo rico", () => {
  it("não avisa sobre style, script inline e on*, mas avisa script externo e iframe", async () => {
    const { validateSunEditorHtml } = await import("@/lib/irroba-blocks/sanitize");
    const html = `<style>.a{}</style><button onclick="x()">b</button><script>root.x=1</script>`;
    expect(validateSunEditorHtml(html, true)).toEqual([]);
    expect(validateSunEditorHtml(html).length).toBeGreaterThan(0);
    const bad = validateSunEditorHtml(`<script src="https://x.js"></script><iframe></iframe>`, true);
    expect(bad.some((w) => /externo/i.test(w))).toBe(true);
    expect(bad.some((w) => /iframe/i.test(w))).toBe(true);
  });
});

describe("correções da revisão final", () => {
  it("script com <!--<script> não prende o resto da página", () => {
    const out = compileRichHtmlBlock(`<script><!--<script></script>x()</script><p>depois</p>`, "s1");
    expect(out).not.toMatch(/<!--|<script(?!>\(function)/);
    expect(out).toContain("<p>depois</p>");
  });

  it("seletor iniciado por combinador é descartado (não atinge irmãos da seção)", () => {
    const out = scopeCss("~ *{display:none} + footer{color:red} > .a{color:blue} .ok{color:green}", "s1");
    expect(out).not.toContain("display:none");
    expect(out).not.toContain("footer");
    expect(out).toContain("#s1 > .a");
    expect(out).toContain("#s1 .ok");
  });

  it("remove @property e @page, que mexem na página inteira", () => {
    const out = scopeCss(
      "@property --primary-background{syntax:'<color>';inherits:false;initial-value:red} @page{margin:0} .a{color:red}",
      "s1"
    );
    expect(out).not.toContain("@property");
    expect(out).not.toContain("@page");
    expect(out).toContain("#s1 .a");
  });
});

describe("hidesContentWithoutScript", () => {
  it("detecta opacity:0/visibility:hidden no <style> sem <script>", () => {
    expect(
      hidesContentWithoutScript("<style>.c{opacity:0;transition:opacity .3s}</style><div class='c'></div>")
    ).toBe(true);
    expect(hidesContentWithoutScript("<style>.c{visibility:hidden}</style>")).toBe(true);
  });
  it("aceita quando há script, opacity parcial ou só estilo inline", () => {
    expect(hidesContentWithoutScript("<style>.c{opacity:0}</style><script>root.x=1</script>")).toBe(false);
    expect(hidesContentWithoutScript("<style>.c{opacity:0.5}.d{opacity:.08}</style>")).toBe(false);
    expect(hidesContentWithoutScript('<div style="opacity:0"></div>')).toBe(false);
    expect(hidesContentWithoutScript("")).toBe(false);
    expect(
      hidesContentWithoutScript(
        "<style>.c{animation:f 1s both}@keyframes f{from{opacity:0}to{opacity:1}}</style>"
      )
    ).toBe(false);
  });
  it("vira aviso no editor da seção rica", () => {
    expect(validateSunEditorHtml("<style>.c{opacity:0}</style>", true).join(" ")).toMatch(
      /ficarão invisíveis/
    );
    expect(validateSunEditorHtml("<style>.c{opacity:0}</style>", false).join(" ")).not.toMatch(
      /ficarão invisíveis/
    );
  });
});
