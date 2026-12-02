import { afterEach, describe, expect, it, vi } from "vitest";

// Sem rede: fetchPublic é trocado por respostas montadas aqui
vi.mock("@/lib/net/safe-fetch", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/net/safe-fetch")>();
  return { ...actual, fetchPublic: vi.fn() };
});

import { fetchPublic } from "@/lib/net/safe-fetch";
import { buildBlockedWarning, detectAccessBlock } from "@/lib/scraper/block-detector";
import { detectPlatform } from "@/lib/scraper/platform-detector";
import {
  buildBlockedStoreData,
  extractStoreFromHtml,
  fetchStoreHtml,
  resolveAssetUrl,
} from "@/lib/scraper/store-extractor";
import { ExtractedStoreDataSchema } from "@/lib/types/blueprint";

const THUMBOR = "https://thumbor.cartpanda.com";
const WATERMARK =
  "filters:watermark(https://assets.mycartpanda.com/shop_1/watermarks/abc.png,10,-10,40,90,15)";

function cartpandaCard(handle: string, title: string, price: string, n: number): string {
  return `
  <div class="grid__item small--one-half medium-up--one-quarter">
    <div class="grid-view-item sale-sold">
      <a class="grid-view-item__link grid-view-item__image-container" href="/products/${handle}">
        <div class="reveal image-size-3">
          <img class="" src="${THUMBOR}/a${n}=/${WATERMARK}/${THUMBOR}/b${n}=/300x300/https://assets.mycartpanda.com/static/products_images/4b/d4/2c/${n}0.png?v=1" alt="">
          <img class="hidden " src="${THUMBOR}/c${n}=/${WATERMARK}/${THUMBOR}/d${n}=/300x300/https://assets.mycartpanda.com/static/products_images/b3/7e/08/${n}1.png?v=1" alt="">
          <div class="hidden"><div class="shop-now fadeInUp animated">Comprar Agora &gt;</div></div>
        </div>
        <div class="subheading grid-view-item__title medium-up--hide">${title}</div>
        <div class="subheading grid-view-item__title small--hide">${title}</div>
        <div class="grid-view-item__meta">
          <span class="visually-hidden">Preço normal</span>
          <span class="product-price__price">${price}</span>
          <span class="product-price__price Installment-Price">ou 10x sem juros</span>
        </div>
      </a>
    </div>
  </div>`;
}

const CHEVRON =
  '<svg aria-hidden="true" class="icon icon-chevron-down" viewBox="0 0 498.98 284.49"><defs><style>.cls-1{fill:#231f20}</style></defs><path class="cls-1" d="M0 0"/></svg>';

/** Formato da home da Maria Madá Joias (CartPanda, tema Debut copiado da Shopify). */
const CARTPANDA_HTML = `<!doctype html>
<html lang="pt-BR"><head>
  <title>Joias em Ouro 18K com Design Autoral | Maria Madá Joias</title>
  <link rel="shortcut icon" href="${THUMBOR}/f=/32x32/https://assets.mycartpanda.com/static/theme_images/e1/12/10/1_favicon.png?v=1">
  <script>window.Shopify = {};</script>
  <script src="https://assets.mycartpanda.com/1/1/assets/new_theme.js?v=1"></script>
</head><body class="template-index">
  <header class="site-header border-bottom logo--center" role="banner">
    <a href="/" class="desktop_header_logo site-header__logo-image"><img src="${THUMBOR}/g=/https://assets.mycartpanda.com/static/theme_images/e1/12/10/1_marca.png?v=1" alt="Maria Madá"></a>
  </header>
  <div class="site-header link_list_bottom" role="banner">
    <nav class="grid__item medium-up--one-whole small--hide" id="AccessibleNav" role="navigation">
      <ul class="site-nav list--inline" id="SiteNav">
        <li class="site-nav--active"><a href="/" class="site-nav__link site-nav__link--main">HOME</a></li>
        <li class="site-nav--has-dropdown count_li" aria-haspopup="true">
          <a href="/collections/aliancas-de-casamento-ouro-18k" class="site-nav__link site-nav__link--main">ALIANÇAS ${CHEVRON}</a>
          <div class="site-nav__dropdown" data-dropdown="">
            <ul><li><a href="/collections/aliancas" class="site-nav__link site-nav__child-link">ALIANÇAS DE CASAMENTO</a></li></ul>
          </div>
        </li>
        <li class="site-nav--has-dropdown count_li"><a href="/collections/aneis-de-noivado" class="site-nav__link site-nav__link--main">ANÉIS DE NOIVADO ${CHEVRON}</a>
          <div class="site-nav__dropdown"><ul><li><a href="/collections/joias-rose" class="site-nav__link site-nav__child-link">JOIAS ROSÉ</a></li></ul></div>
        </li>
        <li><a href="/collections/aneis-em-ouro-18k" class="site-nav__link site-nav__link--main">ANÉIS</a></li>
        <li class="site-nav--has-dropdown"><a href="/collections/pingentes-de-ouro-18k" class="site-nav__link site-nav__link--main">COLARES E PINGENTES ${CHEVRON}</a></li>
      </ul>
    </nav>
  </div>
  <main class="main-content" id="MainContent" role="main">
    <div class="collection-grid"><div class="grid grid--uniform grid--no-gutters">
      <div class="grid__item medium-up--one-quarter four_image small--one-half">
        <div class="collection-grid-item">
          <a href="/collections/aliancas" class="collection-grid-item__link">
            <div class="collection-grid-item__overlay box ratio-container js lazyloaded" style="background-image: url('${THUMBOR}/h1=/400x400/https://assets.mycartpanda.com/static/collection_images/5a/1b/60/1.jpg?v=1')">
              <div class="collection-grid-item__overlay" style="background-image: url('${THUMBOR}/i1=/1024x1024/https://assets.mycartpanda.com/static/collection_images/5a/1b/60/1.jpg?v=1')"></div>
            </div>
            <div class="collection-grid-item__title-wrapper"><div class="heading_with_nosize collection-grid-item__title">Alianças</div></div>
          </a>
        </div>
      </div>
      <div class="grid__item medium-up--one-quarter four_image small--one-half">
        <div class="collection-grid-item">
          <a href="/collections/aneis-solitarios" class="collection-grid-item__link">
            <div class="collection-grid-item__overlay box" style="background-image: url('${THUMBOR}/h2=/400x400/https://assets.mycartpanda.com/static/collection_images/1a/07/bf/2.jpg?v=1')">
              <div class="collection-grid-item__overlay" style="background-image: url('${THUMBOR}/i2=/1024x1024/https://assets.mycartpanda.com/static/collection_images/1a/07/bf/2.jpg?v=1')"></div>
            </div>
            <div class="collection-grid-item__title-wrapper"><div class="collection-grid-item__title">Solitários</div></div>
          </a>
        </div>
      </div>
    </div></div>
    <div class="grid grid--uniform grid--view-items">
      ${cartpandaCard("anel-solitario-ouro-18k", "Anel Solitário Ouro 18k e Diamante", "R$ 3.000,00", 1)}
      ${cartpandaCard("anel-noivado-pedra", "Anel de Noivado Ouro 18K com Pedra Preciosa", "R$ 3.450,00", 2)}
      ${cartpandaCard("alianca-classica", "Aliança Clássica Ouro 18k", "R$ 1.890,00", 3)}
    </div>
  </main>
</body></html>`;

function lojaIntegradaCard(id: number, title: string, oldPrice: string | null, price: string): string {
  const priceBlock = oldPrice
    ? `<div class="preco-produto destaque-preco com-promocao"><div>
         <s class="preco-venda titulo">${oldPrice}</s>
         <strong class="preco-promocional cor-principal titulo" data-sell-price="0">${price}</strong>
       </div>
       <div><span class="preco-parcela">até <strong class="cor-secundaria">2x</strong> de <strong class="cor-secundaria">R$ 29,95</strong></span></div></div>`
    : `<div class="preco-produto destaque-preco"><div><strong class="preco-venda cor-principal titulo">${price}</strong></div></div>`;
  return `
  <li class="span3">
    <div class="listagem-item prod-id-${id} prod-cat-24257270" data-id="${id}">
      <a href="https://www.bertiparfum.com.br/${id}-produto" class="produto-sobrepor" title="${title}"></a>
      <div class="imagem-produto">
        <img loading="lazy" src="https://cdn.awsli.com.br/300x300/2975/2975474/produto/${id}/foto-${id}.jpeg" alt="${title}" class="imagem-principal">
      </div>
      <div class="info-produto">
        <a href="https://www.bertiparfum.com.br/${id}-produto" class="nome-produto cor-secundaria">${title}</a>
        <div>${priceBlock}</div>
      </div>
    </div>
  </li>`;
}

/** Formato da home da Berti Parfum (Loja Integrada, vitrine .listagem-item, sem banners). */
const LOJA_INTEGRADA_HTML = `<!DOCTYPE html>
<html><head>
  <title>Berti Parfum</title>
  <meta property="og:site_name" content="Berti Parfum">
  <link rel="stylesheet" href="https://cdn.awsli.com.br/production/static/loja/estrutura/v1/css/all.min.css">
</head><body>
  <div id="cabecalho">
    <div class="logo"><a href="https://www.bertiparfum.com.br/"><img src="https://cdn.awsli.com.br/400x300/2975/2975474/logo/berti-logo.png" alt="Berti Parfum"></a></div>
  </div>
  <div class="menu superior"><ul class="nivel-um">
    <li class="categoria-id-1"><a href="https://www.bertiparfum.com.br/aguas-perfumadas" title="Aguas Perfumadas"><strong class="titulo cor-secundaria">Aguas Perfumadas</strong></a></li>
    <li class="categoria-id-2"><a href="https://www.bertiparfum.com.br/aromatizante" title="Aromatizante de Ambiente"><strong class="titulo cor-secundaria">Aromatizante de Ambiente</strong></a></li>
    <li class="categoria-id-3"><a href="https://www.bertiparfum.com.br/body-splash" title="Body Splash"><strong class="titulo cor-secundaria">Body Splash</strong></a></li>
    <li class="categoria-id-4"><a href="https://www.bertiparfum.com.br/perfumes" title="Perfumes"><strong class="titulo cor-secundaria">Perfumes</strong></a></li>
  </ul></div>
  <div class="secao-banners"><div class="conteiner"><div id="smarthint-home-position1"></div></div></div>
  <div id="corpo"><div class="vitrine-destaque"><ul>
    ${lojaIntegradaCard(405028475, "Perfume Berti Feminino 15 ml - 07 Inspiração J'adore", "R$ 69,90", "R$ 59,90")}
    ${lojaIntegradaCard(400753263, "Refil de Aromatizante Morango do Amor 100 ml", null, "R$ 79,90")}
    ${lojaIntegradaCard(405444952, "Aromatizante de Ambiente Freesia e Pear 100 ml", null, "R$ 69,90")}
  </ul></div></div>
  <template><div class="listagem-item"><img data-src="https://cdn.awsli.com.br/64x64/--PRODUTO_IMAGEM--" alt="--PRODUTO_NOME--"></div></template>
</body></html>`;

/** Página que o firewall da Loja Integrada devolveu para a Berti Parfum (HTTP 403). */
const LOJA_INTEGRADA_BLOCK_HTML = `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" class="gray">
  <head>
    <title>Acesso Bloqueado</title>
    <link rel="stylesheet" type="text/css" href="https://cdn.awsli.com.br/production/static/css/varnish.css">
  </head>
  <body><div class="u-valign-wrapper"><div class="u-valign"><div class="text">
    <h1>Ops :(</h1>
    <p class="descr">Seu request foi bloqueado por seguran&ccedil;a.</p>
  </div></div></div></body>
</html>`;

describe("CartPanda (tema Debut) — formato da Maria Madá Joias", () => {
  const data = extractStoreFromHtml(CARTPANDA_HTML, "https://mariamadajoias.com.br/");

  it("detecta CartPanda (e não Shopify/Cloudflare) apesar do window.Shopify", () => {
    expect(detectPlatform(CARTPANDA_HTML, { server: "cloudflare" })).toBe("CartPanda");
    expect(data.detectedPlatform).toBe("CartPanda");
  });

  it("lê os cards .grid-view-item com preço, link e as duas fotos (principal e hover)", () => {
    expect(data.products.map((p) => p.title)).toEqual([
      "Anel Solitário Ouro 18k e Diamante",
      "Anel de Noivado Ouro 18K com Pedra Preciosa",
      "Aliança Clássica Ouro 18k",
    ]);
    const first = data.products[0]!;
    expect(first.price).toBe(3000);
    expect(first.productUrl).toBe("https://mariamadajoias.com.br/products/anel-solitario-ouro-18k");
    expect(first.imageUrl).toContain("/300x300/https://assets.mycartpanda.com/static/products_images/4b/d4/2c/10.png");
    expect(first.images).toHaveLength(2);
    expect(first.images[1]).toContain("/products_images/b3/7e/08/11.png");
  });

  it("lê os itens principais do menu, inclusive os que têm submenu, sem o CSS do ícone", () => {
    expect(data.categories.map((c) => c.label)).toEqual([
      "HOME",
      "ALIANÇAS",
      "ANÉIS DE NOIVADO",
      "ANÉIS",
      "COLARES E PINGENTES",
    ]);
    expect(data.categories[1]?.href).toBe("https://mariamadajoias.com.br/collections/aliancas-de-casamento-ouro-18k");
  });

  it("usa os blocos de coleção (background-image) como banners, na maior resolução", () => {
    const mood = data.banners.filter((b) => b.slot === "mood");
    expect(mood).toHaveLength(2);
    expect(mood[0]?.imageUrl).toContain("/i1=/1024x1024/");
    expect(mood[0]?.label).toBe("Alianças");
    expect(mood[0]?.href).toBe("https://mariamadajoias.com.br/collections/aliancas");
  });
});

describe("Loja Integrada — formato da Berti Parfum", () => {
  const data = extractStoreFromHtml(LOJA_INTEGRADA_HTML, "https://www.bertiparfum.com.br/");

  it("lê os produtos da vitrine .listagem-item com foto ampliada no CDN", () => {
    expect(data.detectedPlatform).toBe("Loja Integrada");
    expect(data.products).toHaveLength(3);
    expect(data.products[0]?.imageUrl).toBe(
      "https://cdn.awsli.com.br/800x800/2975/2975474/produto/405028475/foto-405028475.jpeg"
    );
    expect(data.categories.map((c) => c.label)).toEqual([
      "Aguas Perfumadas",
      "Aromatizante de Ambiente",
      "Body Splash",
      "Perfumes",
    ]);
  });

  it("usa o preço promocional e guarda o riscado como preço 'de'", () => {
    expect(data.products[0]?.price).toBe(59.9);
    expect(data.products[0]?.compareAtPrice).toBe(69.9);
    expect(data.products[1]?.price).toBe(79.9);
    expect(data.products[1]?.compareAtPrice).toBeUndefined();
  });

  it("não amplia o logo nem URLs fora de /produto/", () => {
    expect(resolveAssetUrl("https://cdn.awsli.com.br/400x300/2975/2975474/logo/berti-logo.png", "https://x.com.br")).toBe(
      "https://cdn.awsli.com.br/400x300/2975/2975474/logo/berti-logo.png"
    );
  });
});

describe("Página de bloqueio (WAF/anti-bot)", () => {
  afterEach(() => vi.mocked(fetchPublic).mockReset());

  it("reconhece a página 'Acesso Bloqueado' da Loja Integrada e o desafio da Cloudflare", () => {
    expect(detectAccessBlock(LOJA_INTEGRADA_BLOCK_HTML, 403)).toMatch(/firewall da loja.*HTTP 403/);
    expect(
      detectAccessBlock(
        '<html><head><title>Just a moment...</title></head><body><script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1"></script></body></html>',
        403
      )
    ).toMatch(/Cloudflare/);
  });

  it("não confunde vitrine real com bloqueio", () => {
    expect(detectAccessBlock(LOJA_INTEGRADA_HTML, 200)).toBeNull();
    expect(detectAccessBlock(CARTPANDA_HTML, 200)).toBeNull();
  });

  it("fetchStoreHtml não entrega a página de bloqueio como se fosse a loja", async () => {
    vi.mocked(fetchPublic).mockResolvedValueOnce(
      new Response(LOJA_INTEGRADA_BLOCK_HTML, { status: 403, headers: { "content-type": "text/html" } })
    );
    const res = await fetchStoreHtml("https://www.bertiparfum.com.br/");
    expect(res.html).toBe("");
    expect(res.status).toBe(403);
    expect(res.blockedReason).toMatch(/firewall/);
  });

  it("fetchStoreHtml devolve a vitrine normal com status", async () => {
    vi.mocked(fetchPublic).mockResolvedValueOnce(
      new Response(LOJA_INTEGRADA_HTML, { status: 200, headers: { "content-type": "text/html" } })
    );
    const res = await fetchStoreHtml("https://www.bertiparfum.com.br/");
    expect(res.blockedReason).toBeUndefined();
    expect(res.html).toContain("listagem-item");
  });

  it("dados de loja bloqueada passam no schema e trazem o motivo no aviso", () => {
    const reason = detectAccessBlock(LOJA_INTEGRADA_BLOCK_HTML, 403)!;
    const blocked = buildBlockedStoreData("https://www.bertiparfum.com.br/", reason);
    expect(ExtractedStoreDataSchema.parse(blocked).storeName).toBe("bertiparfum.com.br");
    expect(blocked.products).toEqual([]);
    expect(blocked.extractionWarnings?.[0]).toBe(buildBlockedWarning(reason, false));
    expect(blocked.extractionWarnings?.[0]).toMatch(/bloqueou a leitura automática \(firewall da loja/);
  });
});
