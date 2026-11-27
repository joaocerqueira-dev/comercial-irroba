/**
 * Composição, tipografia e movimento (skill-lime, referencias/composicao.md).
 */

/** Fontes que modelos de IA escolhem para "parecer design". Só entram se vierem da marca. */
export const AI_FONTS = new Set([
  "fraunces",
  "instrument serif",
  "playfair display",
  "playfair",
  "cormorant",
  "cormorant garamond",
  "dm serif display",
  "libre baskerville",
  "space grotesk",
  "syne",
  "sora",
  "geist",
  "cal sans",
  "outfit",
  "plus jakarta sans",
]);

/** Aceitas, mas não como única fonte da página. */
export const SOLO_FONTS = new Set(["inter", "poppins", "montserrat"]);

export const SYSTEM_FONTS = new Set([
  "sans-serif",
  "serif",
  "monospace",
  "cursive",
  "system-ui",
  "-apple-system",
  "blinkmacsystemfont",
  "segoe ui",
  "arial",
  "helvetica",
  "helvetica neue",
  "georgia",
  "times new roman",
  "roboto",
  "inherit",
  "initial",
  "ui-sans-serif",
  "ui-serif",
  "ui-monospace",
  "courier new",
  "verdana",
  "tahoma",
  "apple color emoji",
  "segoe ui emoji",
]);

export function isAiFont(name: string | undefined | null): boolean {
  return !!name && AI_FONTS.has(name.trim().toLowerCase());
}

export const COMPOSITION_RULES_PROMPT = `COMPOSIÇÃO:
- Contra a fórmula: nunca a ordem "abertura, quatro condições, escolha por categoria, lista de 4, faixa com foto e cor chapada, lista de 3, newsletter". Comece pelo esqueleto da referência escolhida e pela ideia central.
- Até 3 blocos de Conteúdo HTML. Um muito forte vale mais que três corretos. "Retângulo de foto ao lado de retângulo de cor com título" no máximo uma vez por home.
- Imagem manda: a primeira dobra é dominada por imagem forte (campanha, arte nova ou foto real de ponta a ponta). Foto de produto pequena em grade não abre home. Bloco grande só com foto classe A.
- Tipografia: a fonte do título sai do desenho do logo, da embalagem ou das artes da marca, e é usada grande (abertura de 64 a 104px no computador, 44 a 56px no celular). Não destaque uma palavra do título com cor, itálico ou outro peso. Caixa alta grande com line-height mínimo de .95 (acentos).
- Fontes que não são ponto de partida: ${[...AI_FONTS].join(", ")}; Inter, Poppins ou Montserrat como única fonte.
- Sem acabamento de template: rótulo em caixa alta espaçada acima de cada título, pontos médios, seta no botão, números 01/02/03 fora de sequência real, fundo creme com serifa de alto contraste, linha decorativa antes de frases.
- Ritmo: alterne faixas claras e escuras (escuro nunca encosta em escuro) e larguras (100% → 1280px → lista → 100%). Nunca dois blocos parecidos em sequência. Listas em tamanhos diferentes. Espaço entre seções de 56 a 96px no computador.
- Movimento: 1 assinatura nascida do ofício da loja + 2 a 4 apoios discretos. Só transform e opacity, CSS puro, loop lento (15s+), e @media (prefers-reduced-motion:reduce) desligando tudo. Hover só com movimento, sem trocar cor.
- Bloco interativo diz o que fazer e devolve algo útil (trocar o produto, levar à compra ou ao WhatsApp com mensagem pronta).
- Celular de verdade: grades viram carrossel, alvo de toque de 40px+, texto de apoio a partir de 13px (nunca abaixo de 11px), sem rolagem lateral.`;
