/**
 * Formata o HTML do editor (indentação, uma tag por linha, CSS e JS de <style>/<script>) com o Prettier.
 * `htmlWhitespaceSensitivity: "css"` preserva a renderização: só quebra linha onde o espaço é irrelevante.
 * Plugins carregados sob demanda para não pesar o bundle do Studio. Em erro de parse, devolve o original.
 */
export async function formatHtml(html: string): Promise<string> {
  if (!html.trim()) return html;
  try {
    const [prettier, htmlPlugin, postcssPlugin, babelPlugin, estreePlugin] = await Promise.all([
      import("prettier/standalone"),
      import("prettier/plugins/html"),
      import("prettier/plugins/postcss"),
      import("prettier/plugins/babel"),
      import("prettier/plugins/estree"),
    ]);
    const out = await prettier.format(html, {
      parser: "html",
      plugins: [htmlPlugin, postcssPlugin, babelPlugin, estreePlugin],
      printWidth: 100,
      tabWidth: 2,
      htmlWhitespaceSensitivity: "css",
      bracketSameLine: true,
    });
    return out.trimEnd() + "\n";
  } catch {
    return html;
  }
}
