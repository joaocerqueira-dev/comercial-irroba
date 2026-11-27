/**
 * O que o tema Lime faz nativamente e o que não existe (skill-lime, referencias/lime-permite.md,
 * medido na loja de teste em 13/11/2026). Tudo que não é nativo entra só como Conteúdo HTML.
 */

export interface LimeArea {
  area: string;
  modulo: string;
  nativo: string;
  proibido: string;
}

export const LIME_NATIVE_MODULES = [
  "Tarja informativa (overline)",
  "Cabeçalho (layout-1, layout-2, layout-3)",
  "Banner v2",
  "Banner Tarja",
  "Lista de produtos",
  "Newsletter",
  "Rodapé",
] as const;

export const LIME_CAPABILITIES: LimeArea[] = [
  {
    area: "Cabeçalho",
    modulo: "header",
    nativo:
      "3 layouts: layout-1 (logo esq + categorias centro + ícones dir), layout-2 (logo esq + ícones dir + categorias abaixo), layout-3 (busca esq + logo centro + ícones dir + categorias abaixo). Largura cápsula ou toda, posição relative/sticky/fixed, ocultar ao rolar, fundo com opacidade/blur/gradiente, botões redondos 40×40 para busca, conta e sacola, item 'todas as categorias'. No celular: ☰ à esquerda, logo, busca/conta/sacola.",
    proibido:
      "Campo de busca aberto (<input>) no cabeçalho (a busca é só o ícone). Botão ☰ no desktop. Mega-menu fora da árvore de categorias.",
  },
  {
    area: "Tarja do topo",
    modulo: "overline / banner_tarja",
    nativo:
      "overline: faixa acima do cabeçalho, uma mensagem por vez (carrossel, autoplay ~4s). banner_tarja: itens com imagem + texto (horizontal, vertical ou só imagem), 3/2/1 por vez.",
    proibido: "Tarja overline com várias mensagens lado a lado ao mesmo tempo.",
  },
  {
    area: "Banners",
    modulo: "banner_v2 / bannerVideo",
    nativo:
      "banner_v2: grade desenhada (x/y/w/h em %) ou carrossel com imagens desktop e mobile separadas, setas, bolinhas, fade/slide, autoplay, largura 1280px ou 100%. bannerVideo: YouTube/Vimeo.",
    proibido:
      "Texto HTML, título e botão nativos sobre a imagem do banner_v2 (a arte é imagem; texto vivo sobre foto vai em Conteúdo HTML ou productList--banner).",
  },
  {
    area: "Listas de produto",
    modulo: "productList / tabsModule",
    nativo:
      "Manual, mais vendidos, promoção, lançamentos, por categoria etc. Grade de 1, 2, 3, 4 ou 6 colunas ou carrossel. Banner lateral nativo (productList--banner) com título, texto e CTA. Contador regressivo, etiquetas, abas (tabsModule).",
    proibido: "Card de produto reinventado só pelo editor. Filtro inline por atributo dentro da lista.",
  },
  {
    area: "Conteúdo HTML",
    modulo: "module/html",
    nativo:
      "HTML, <style>, SVG inline, até ~400 KB. Herda variáveis do :root (--primary, --secondary, --neutral, --background, --text, --title-font-family, --text-font-family) e a classe radius-* do body. Largura 1280px ou 100%. Entra na Home, Produto, Categorias e Informação.",
    proibido: "Variáveis de servidor (carrinho, usuário logado) no template. Bibliotecas externas pesadas.",
  },
  {
    area: "Rodapé",
    modulo: "footerInformation / footerSeals / footerLegal",
    nativo:
      "Largura, fundo, contatos, tipografia, cores, redes, selos nativos e seal_custom (HTML livre de selo).",
    proibido: "Colunas arbitrárias (os links vêm das páginas cadastradas no painel).",
  },
  {
    area: "Cores e fontes",
    modulo: "settings_save / editStyles",
    nativo:
      "8 tokens (primary, secondary, neutral, body, cada um com -background e -foreground) + 4 dos botões. ~1.960 Google Fonts para título e texto. border-radius none/small/medium/large.",
    proibido: "Pesos 300/500/600 ou tamanhos fora da escala sem CSS extra no módulo HTML.",
  },
];

export const LIME_RULES_PROMPT = `O QUE O TEMA LIME PERMITE (não invente componente nativo):
Módulos nativos: ${LIME_NATIVE_MODULES.join(", ")}. Todo o resto entra SOMENTE como Conteúdo HTML (largura 1280px ou 100%), com <style> próprio e classes com o prefixo da loja. Não mexer na aba de CSS/JS do tema.
${LIME_CAPABILITIES.map((c) => `- ${c.area} (${c.modulo}): ${c.nativo} PROIBIDO: ${c.proibido}`).join("\n")}
Recurso incerto vira "não confirmado" e é feito em Conteúdo HTML.`;
