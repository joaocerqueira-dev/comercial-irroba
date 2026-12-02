/**
 * Regras de um bloco de Conteúdo HTML do tema Lime: as mesmas para o editor (ai-html) e para a proposta.
 * O `<style>` só passa no sanitize se todo seletor começar pelo prefixo da loja.
 */
export type HtmlWidthMode = "container" | "full";

export function htmlBlockRulesPrompt(prefix: string, widthMode: HtmlWidthMode): string {
  return [
    `Regras do bloco (Conteúdo HTML do tema Lime):`,
    `Largura: ${widthMode === "full" ? "largura total (full-bleed)" : "container alinhado (max-width: 1280px, margin: 0 auto)"}.`,
    `1. Entregue um bloco autocontido: um único <style> no início e, depois, o HTML semântico. CSS puro, sem bibliotecas.`,
    `2. Toda classe começa por "${prefix}-" e TODO seletor do <style> começa por uma classe .${prefix}-. Nada de html, body, :root, *, #id ou tag solta no início do seletor; sem CSS aninhado. Nomes de @keyframes também começam por ${prefix}-.`,
    `3. PROIBIDO: <script>, <iframe>, <form>, <input>, <link>, atributos on* (onclick, onload...), position:fixed e @font-face.`,
    `4. Cores e fontes pelas variáveis do Lime: var(--primary-background), var(--primary-foreground), var(--secondary-background), var(--secondary-foreground), var(--neutral-background), var(--neutral-foreground), var(--body-background), var(--body-foreground), var(--btn-primary-background), var(--btn-primary-color), var(--title-font-family), var(--text-font-family). Fonte extra só com @import do Google Fonts como primeira linha do <style>.`,
    `5. Responsivo com @media, de 390px a 1440px, sem rolagem lateral. Contraste mínimo de 4.5:1 entre texto e fundo. Foco de teclado visível.`,
    `6. Movimento só em CSS, com @media (prefers-reduced-motion:reduce) desligando tudo. O conteúdo precisa aparecer mesmo sem animação.`,
  ].join("\n");
}
