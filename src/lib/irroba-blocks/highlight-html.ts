/**
 * Realce de sintaxe leve para o editor HTML do Studio (sem dependências).
 * Devolve HTML seguro: todo texto do usuário é escapado e só recebe <span class="hl-*">.
 * Cobre tags/atributos/comentários e, dentro de <style>/<script>, CSS e JS básicos.
 */

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function span(cls: string, text: string): string {
  return text ? `<span class="hl-${cls}">${esc(text)}</span>` : "";
}

const ATTR_RE = /(\s+)([^\s=/>"']+)(?:(\s*=\s*)("[^"]*"?|'[^']*'?|[^\s>]+))?/y;

function highlightTag(tag: string): string {
  const m = /^(<\/?)([A-Za-z][\w:-]*)/.exec(tag);
  if (!m) return esc(tag);
  let out = span("punct", m[1]) + span("tag", m[2]);
  let i = m[0].length;
  while (i < tag.length) {
    ATTR_RE.lastIndex = i;
    const a = ATTR_RE.exec(tag);
    if (a) {
      out += esc(a[1]) + span("attr", a[2]);
      if (a[3] !== undefined) out += span("punct", a[3]) + span("value", a[4] ?? "");
      i = ATTR_RE.lastIndex;
    } else {
      out += span("punct", tag.slice(i));
      break;
    }
  }
  return out;
}

const CSS_RE =
  /(\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(@[\w-]+)|(--[\w-]+|[a-z-]+)(?=\s*:[^{};]*(?:;|}|$))|(#[0-9a-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|rem|em|%|vh|vw|s|ms|deg|fr)?\b)|([{}])/g;

function highlightCss(css: string): string {
  let out = "";
  let last = 0;
  for (const m of css.matchAll(CSS_RE)) {
    out += esc(css.slice(last, m.index));
    const [t, comment, str, at, prop, num] = m;
    out += comment
      ? span("comment", t)
      : str
        ? span("value", t)
        : at
          ? span("keyword", t)
          : prop
            ? span("attr", t)
            : num
              ? span("number", t)
              : span("punct", t);
    last = m.index + t.length;
  }
  return out + esc(css.slice(last));
}

const JS_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|\b(const|let|var|function|return|if|else|for|while|do|new|this|of|in|class|try|catch|finally|throw|typeof|instanceof|async|await|true|false|null|undefined|break|continue|switch|case|default)\b|(\b\d*\.?\d+\b)/g;

function highlightJs(js: string): string {
  let out = "";
  let last = 0;
  for (const m of js.matchAll(JS_RE)) {
    out += esc(js.slice(last, m.index));
    const [t, comment, str, kw] = m;
    out += span(comment ? "comment" : str ? "value" : kw ? "keyword" : "number", t);
    last = m.index + t.length;
  }
  return out + esc(js.slice(last));
}

const TOKEN_RE = /<!--[\s\S]*?(?:-->|$)|<\/?[A-Za-z][^<>]*>?|[^<]+|</g;

export function highlightHtml(src: string): string {
  let out = "";
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(src))) {
    const t = m[0];
    if (t.startsWith("<!--")) {
      out += span("comment", t);
    } else if (/^<[A-Za-z]/.test(t)) {
      out += highlightTag(t);
      const raw = /^<(style|script)\b/i.exec(t)?.[1]?.toLowerCase();
      if (raw && t.endsWith(">")) {
        const close = src.toLowerCase().indexOf(`</${raw}`, TOKEN_RE.lastIndex);
        const end = close === -1 ? src.length : close;
        const body = src.slice(TOKEN_RE.lastIndex, end);
        out += raw === "style" ? highlightCss(body) : highlightJs(body);
        TOKEN_RE.lastIndex = end;
      }
    } else if (t.startsWith("</")) {
      out += highlightTag(t);
    } else {
      out += esc(t);
    }
  }
  return out;
}
