// Filtro "rico" da seção de Conteúdo HTML: aceita <style> e <script> inline (animações),
// como o módulo Conteúdo HTML da Irroba, mas com CSS escopado no id da seção e scripts isolados.
import * as cheerio from "cheerio";
import postcss, { type AtRule, type Rule } from "postcss";
import { isForbiddenCssDeclaration, safeJsonForScript, sanitizeHtmlTree } from "./sanitize";
export { hidesContentWithoutScript } from "./sanitize";

const FORBIDDEN_RICH_HTML_TAGS = [
  "script[src]",
  "iframe",
  "object",
  "embed",
  "applet",
  "base",
  "meta",
  "link",
  "head",
  "html",
  "body",
  "form",
  "input",
  "textarea",
  "select",
  "template",
  "noscript",
  "math",
].join(", ");

/** Sanitiza mantendo <style>, <script> inline e on*. Idempotente: não escopa nem envolve nada. */
export function sanitizeRichHtmlBlock(rawHtml: string | undefined | null): string {
  return sanitizeHtmlTree(rawHtml, FORBIDDEN_RICH_HTML_TAGS, true);
}

/** Equivalente a CSS.escape para identificadores (sem depender do DOM). */
function cssEscapeIdent(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    const code = value.charCodeAt(i);
    if (code === 0) out += "�";
    else if (code < 0x20 || code === 0x7f || (i === 0 && /[0-9]/.test(ch))) out += `\\${code.toString(16)} `;
    else if (code >= 0x80 || /[a-zA-Z0-9_-]/.test(ch)) out += ch;
    else out += `\\${ch}`;
  }
  return out;
}

const GLOBAL_SELECTOR = /^(?::root|html|body)(?![\w-])/i;

/**
 * Escopa um CSS no elemento `#scopeId`: prefixa seletores (`:root`/`html`/`body` viram o
 * próprio id), renomeia @keyframes com sufixo do id e remove @import, @charset, @font-face
 * fora do Google Fonts e declarações proibidas (mesmas regras do estilo inline).
 */
export function scopeCss(css: string, scopeId: string): string {
  let root;
  try {
    root = postcss.parse(css);
  } catch {
    return "";
  }
  const scope = `#${cssEscapeIdent(scopeId)}`;
  const suffix = scopeId.replace(/[^a-zA-Z0-9_-]+/g, "-");
  const keyframeNames = new Map<string, string>();

  root.walkAtRules((at: AtRule) => {
    const name = at.name.toLowerCase();
    // Regras que valem para a página inteira, não só para a seção
    if (name === "import" || name === "charset" || name === "property" || name === "page")
      return void at.remove();
    if (name === "font-face" && !/fonts\.gstatic\.com/i.test(at.toString())) return void at.remove();
    if (/^(-webkit-)?keyframes$/.test(name)) {
      const renamed = `${at.params.trim()}-${suffix}`;
      keyframeNames.set(at.params.trim(), renamed);
      at.params = renamed;
    }
  });

  root.walkRules((rule: Rule) => {
    const parent = rule.parent as AtRule | undefined;
    if (parent?.type === "atrule" && /keyframes$/i.test(parent.name)) return;
    // Seletor que começa com ~ ou + viraria "#id ~ *" e atingiria irmãos fora da seção
    const selectors = rule.selectors.map((sel) => sel.trim()).filter((sel) => !/^[~+]/.test(sel));
    if (selectors.length === 0) return void rule.remove();
    rule.selectors = selectors.map((s) =>
      GLOBAL_SELECTOR.test(s) ? s.replace(GLOBAL_SELECTOR, scope) : `${scope} ${s}`
    );
  });

  root.walkDecls((decl) => {
    if (isForbiddenCssDeclaration(`${decl.prop}:${decl.value}`)) return void decl.remove();
    if (/^(-webkit-)?animation(-name)?$/i.test(decl.prop) && keyframeNames.size > 0) {
      decl.value = decl.value.replace(/[\w-]+/g, (tok) => keyframeNames.get(tok) ?? tok);
    }
  });

  return root.toString().replace(/<\/style/gi, "<\\/style");
}

/**
 * HTML pronto para a prévia e para colar na Irroba: sanitiza, escopa cada <style> em
 * `#scopeId` e envolve cada <script> num IIFE que recebe a seção (`root`) e isola erros.
 */
export function compileRichHtmlBlock(rawHtml: string | undefined | null, scopeId: string): string {
  const clean = sanitizeRichHtmlBlock(rawHtml);
  if (!clean || !/<(style|script)[\s>]/i.test(clean)) return clean;

  const $ = cheerio.load(`<div id="__irb_rich_root__">${clean}</div>`);
  const root = $("#__irb_rich_root__");
  root.find("style").each((_, el) => {
    $(el).text(scopeCss($(el).text(), scopeId));
  });
  const target = safeJsonForScript(scopeId);
  root.find("script").each((_, el) => {
    // Também "<!--" e "<script": juntos põem o parser no estado que ignora o </script> seguinte
    const code = $(el)
      .text()
      .replace(/<\/script/gi, "<\\/script")
      .replace(/<script/gi, "<\\script")
      .replace(/<!--/g, "<\\!--");
    $(el).text(
      `(function(root){try{${code}\n}catch(e){console.warn("[irb-html]",e)}})(document.getElementById(${target}));`
    );
  });
  return root.html()?.trim() ?? "";
}
