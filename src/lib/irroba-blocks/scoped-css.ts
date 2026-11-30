/**
 * CSS de bloco Conteúdo HTML: o <style> é aceito quando todo seletor começa por uma classe com
 * o prefixo da loja (regra da skill-lime). O CSS é reescrito a partir da árvore do postcss,
 * nunca copiado: o que não é reconhecido como seguro sai, com um aviso para quem edita.
 */
import postcss, { type AtRule, type ChildNode, type Container, type Declaration, type Rule } from "postcss";

const PREFIX_RE = /^[a-z][a-z0-9]{1,9}$/;

/** Prefixos de classes do tema e do preview: um bloco não pode estilizar esses elementos. */
const RESERVED_PREFIXES = new Set([
  "btn", "clear", "common", "container", "filter", "footer", "header", "html", "irb", "irroba", "js", "lime",
  "list", "page", "platform", "price", "product", "radius", "store", "swiper", "theme", "toolbar",
]);

export function isValidPrefix(prefix: string | undefined | null): prefix is string {
  return !!prefix && PREFIX_RE.test(prefix) && !RESERVED_PREFIXES.has(prefix);
}

/** Prefixo da loja a partir do nome: iniciais ("Gato Feliz" vira "gf") ou as 2 primeiras letras. */
export function storePrefix(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const initials = words.length > 1 ? words.slice(0, 3).map((w) => w[0]).join("") : (words[0] ?? "").slice(0, 2);
  const candidate = /^[a-z]/.test(initials) ? initials : `l${initials}`;
  const padded = candidate.length < 2 ? `${candidate}x` : candidate;
  return isValidPrefix(padded) ? padded : `${padded}x`;
}

const FONT_IMPORT_RE =
  /^(?:url\(\s*)?["']?(https:\/\/fonts\.googleapis\.com\/css2?\?[A-Za-z0-9=&:;@,.+%_|-]+)["']?\s*\)?$/;
const CONDITIONAL_AT_RULES = new Set(["media", "supports", "container"]);
const KEYFRAMES_RE = /^(?:-webkit-)?keyframes$/;
const KEYFRAME_STEP_RE = /^(?:from|to|\d+(?:\.\d+)?%)$/;
const SAFE_POSITIONS = new Set(["static", "relative", "absolute", "sticky", "-webkit-sticky"]);
const UNSAFE_VALUE_RE = /expression\(|javascript:|vbscript:|-moz-binding|image-set\(|@import/i;
const URL_RE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"']*))\s*\)/gi;

function isSafeUrl(raw: string): boolean {
  const url = raw.trim();
  return /^https:\/\//i.test(url) || /^\/api\/captures\/[A-Za-z0-9._-]+$/.test(url);
}

/** Declaração segura? Devolve o motivo da recusa, ou null. */
function declarationProblem({ prop, value }: Declaration): string | null {
  const p = prop.toLowerCase();
  if (!/^(?:--)?-?[a-z][a-z0-9-]*$/i.test(prop)) return "propriedade inválida";
  if (p === "behavior" || p === "-moz-binding") return "propriedade não permitida";
  // Escape CSS esconde palavra proibida (posi\74ion); só faz sentido em content ("\201C")
  if (value.includes("\\") && !(p === "content" && /^(["'])(?:\\[0-9a-f]{1,6}\s?|[^\\"'])*\1$/i.test(value.trim()))) {
    return "escape (\\) fora de content";
  }
  if (/[<{}]|\/\*/.test(value)) return "caractere não permitido";
  if (UNSAFE_VALUE_RE.test(value.replace(/\s+/g, ""))) return "valor não permitido";
  if (p === "position" && !SAFE_POSITIONS.has(value.trim().toLowerCase())) return "position só relative, absolute ou sticky";
  const rest = value.replace(URL_RE, (_, a, b, c) => (isSafeUrl(a ?? b ?? c ?? "") ? "" : "url("));
  if (/url\(/i.test(rest)) return "url() só https ou imagem da própria loja";
  return null;
}

export interface ScopedCss {
  css: string;
  problems: string[];
}

/** Primeiro prefixo válido usado no CSS (`.gf-bloco` dá "gf"). */
export function inferPrefix(css: string): string | undefined {
  let found: string | undefined;
  try {
    postcss.parse(css).walkRules((rule) => {
      const m = /^\.([a-z][a-z0-9]{1,9})-/.exec(rule.selector.trim());
      if (m && isValidPrefix(m[1])) {
        found = m[1];
        return false;
      }
    });
  } catch {
    /* CSS inválido: sanitizeScopedCss avisa */
  }
  return found;
}

/**
 * Mantém só o CSS preso ao prefixo. Sem `prefix`, usa o do primeiro seletor válido.
 * Idempotente: sanitizar o resultado devolve o mesmo CSS.
 */
export function sanitizeScopedCss(rawCss: string, prefix?: string): ScopedCss {
  const problems: string[] = [];
  const note = (msg: string) => {
    if (!problems.includes(msg)) problems.push(msg);
  };
  let root: postcss.Root;
  try {
    root = postcss.parse(rawCss);
  } catch {
    return { css: "", problems: ["O CSS do <style> tem erro de sintaxe e foi removido."] };
  }
  const pre = isValidPrefix(prefix) ? prefix : inferPrefix(rawCss);
  const imports: string[] = [];

  const declarations = (node: Container): string => {
    const out: string[] = [];
    node.each((child: ChildNode) => {
      if (child.type === "comment") return;
      if (child.type !== "decl") {
        note("CSS aninhado (regra dentro de regra) foi removido.");
        return;
      }
      const problem = declarationProblem(child);
      if (problem) note(`Removido "${child.prop}: ${child.value.slice(0, 60)}": ${problem}.`);
      else out.push(`${child.prop}:${child.value.trim()}${child.important ? "!important" : ""}`);
    });
    return out.join(";");
  };

  const ruleCss = (rule: Rule): string => {
    const kept = pre
      ? rule.selectors.filter(
          (s) => new RegExp(`^\\.${pre}-[A-Za-z0-9_-]+(?![A-Za-z0-9_-])`).test(s) && !/[\\<{}]|\/\*/.test(s),
        )
      : [];
    for (const s of rule.selectors) {
      if (!kept.includes(s)) note(`Seletor "${s.slice(0, 60)}" removido: comece por .${pre ?? "prefixo"}-`);
    }
    const body = kept.length ? declarations(rule) : "";
    return body ? `${kept.join(",")}{${body}}` : "";
  };

  const keyframesCss = (at: AtRule): string => {
    const name = at.params.trim();
    if (!pre || !new RegExp(`^${pre}-[A-Za-z0-9_-]+$`).test(name)) {
      note(`@keyframes "${name.slice(0, 40)}" removido: o nome precisa começar por ${pre ?? "prefixo"}-`);
      return "";
    }
    const steps: string[] = [];
    at.each((child) => {
      if (child.type !== "rule" || !child.selectors.every((s) => KEYFRAME_STEP_RE.test(s))) return;
      const body = declarations(child);
      if (body) steps.push(`${child.selectors.join(",")}{${body}}`);
    });
    return steps.length ? `@${at.name.toLowerCase()} ${name}{${steps.join("")}}` : "";
  };

  const nodesCss = (nodes: ReadonlyArray<ChildNode>, top: boolean): string =>
    nodes
      .map((node) => {
        if (node.type === "comment") return "";
        if (node.type === "rule") return ruleCss(node);
        if (node.type !== "atrule") {
          note("Declaração solta fora de uma regra foi removida.");
          return "";
        }
        const name = node.name.toLowerCase();
        if (name === "import" && top) {
          const url = FONT_IMPORT_RE.exec(node.params.trim())?.[1];
          if (url) imports.push(`@import url("${url}");`);
          else note("@import removido: só fontes do Google Fonts (https://fonts.googleapis.com).");
          return "";
        }
        if (KEYFRAMES_RE.test(name)) return keyframesCss(node);
        if (CONDITIONAL_AT_RULES.has(name) && node.nodes && !/[\\{};]|<\/|<!|\/\*/.test(node.params)) {
          const inner = nodesCss(node.nodes, false);
          return inner ? `@${name} ${node.params.trim()}{${inner}}` : "";
        }
        note(`@${name} não é permitido e foi removido.`);
        return "";
      })
      .join("");

  const body = nodesCss(root.nodes, true);
  return { css: [...new Set(imports)].join("") + body, problems };
}
