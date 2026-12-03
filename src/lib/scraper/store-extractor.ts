import { BROWSER_USER_AGENT } from "@/lib/net/constants";
import crypto from "node:crypto";
import { getSharedBrowser } from "./browser";
import { isPublicHttpUrl, UnsafeUrlError } from "@/lib/net/safe-url";
import { mirrorFilePrefix } from "@/lib/files/captures";
import { fetchPublic, followPublicRedirects, readBufferCapped, readTextCapped } from "@/lib/net/safe-fetch";
import { gotoPublic, installSsrfGuard, withPageTimeout } from "./page-guard";
import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import type { APIRequestContext } from "playwright";
import { detectPlatform } from "./platform-detector";
import { buildBlockedWarning, detectAccessBlock } from "./block-detector";
import type {
  ExtractedBanner,
  ExtractedProduct,
  ExtractedStoreData,
} from "@/lib/types/blueprint";
import { MAX_IMAGE_URL_LENGTH } from "@/lib/types/blueprint";

/** Teto por imagem espelhada (memória por job). */
const MAX_MIRROR_IMAGE_BYTES = 8_000_000;

/** Tamanho pedido ao CDN da Loja Integrada para foto de produto (a vitrine usa 300x300). */
const AWSLI_PRODUCT_SIZE = "800x800";

function valueIsNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

export function parseBrlPrice(raw: string | number | undefined | null): number | undefined {
  if (valueIsNumber(raw)) {
    return raw > 0 ? Number(raw.toFixed(2)) : undefined;
  }
  if (!raw || typeof raw !== "string") return undefined;

  const cleaned = raw.replace(/\s+/g, " ").trim();
  const brMatch = cleaned.match(/(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/);
  if (brMatch) {
    const normalized = brMatch[1].replace(/\./g, "").replace(",", ".");
    const num = parseFloat(normalized);
    return Number.isFinite(num) && num > 0 ? num : undefined;
  }

  const usMatch = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (usMatch) {
    const num = parseFloat(usMatch[1]);
    return Number.isFinite(num) && num > 0 ? num : undefined;
  }

  return undefined;
}

const PLACEHOLDER_PATH_REGEX =
  /(?:^|[/._-])(blank|spacer|pixel|1x1|loading|loader|no[-_]?image|sem[-_]?imagem|placeholder)(?:[/._-]|$)/i;

const NON_CONTENT_ASSET_REGEX =
  /(?:^|[/_.-])(icons?|logos?|favicon|sprite|badges?|selos?|bandeiras?|payments?|pagamentos?)(?:$|[/_.-])|(?:^|[/_.-])whatsapp[-_.]?(?:icon|btn|button|logo|float|widget|svg)(?:$|[/_.-])|(?:^|[/_.-])(?:pix[-_.]?(?:icon|logo)|visa|mastercard|hipercard|amex|american[-_]?express|boleto|reclame[-_.]?aqui|ebit|google[-_.]?safe|selo[-_.]?seguranca)(?:$|[/_.-])|(?:^|[/._-])(?:pix|elo)\.(?:png|webp|jpg|jpeg|svg|gif)(?:$|\?)/i;

/** Returns true when the raw URL is an uninterpolated template token or placeholder image. */
export function isPlaceholderImageUrl(raw: string | undefined | null): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (
    trimmed.startsWith("data:image/svg+xml") ||
    trimmed.startsWith("data:image/gif")
  ) {
    return true;
  }
  if (
    /\$[a-z_][a-z0-9_]*|\{\{|\}\}|\$\{|%7b%7b|%24image/i.test(trimmed) ||
    /^(?:undefined|null)$/i.test(trimmed) ||
    /\/(?:undefined|null)(?:\?.*)?$/i.test(trimmed)
  ) {
    return true;
  }
  const withoutQuery = trimmed.split("?")[0] ?? trimmed;
  return PLACEHOLDER_PATH_REGEX.test(withoutQuery);
}

/** Returns true for theme icons, logos, payment badges, or chat widgets (never rejecting user-uploaded whatsapp-image photos). */
export function isNonContentAssetUrl(url: string): boolean {
  if (!url) return true;
  if (/whatsapp(?:[-_. ]|%20)?image/i.test(url)) {
    return /(?:^|[/_.-])(favicon|sprite|badges?|selos?)(?:$|[/_.-])/i.test(url);
  }
  return NON_CONTENT_ASSET_REGEX.test(url);
}

export function resolveAssetUrl(rawUrl: string | undefined | null, baseUrl: string): string | undefined {
  if (!rawUrl) return undefined;
  let trimmed = rawUrl.trim();
  if (isPlaceholderImageUrl(trimmed)) {
    return undefined;
  }
  // Parse srcset candidates safely (only split on commas followed by a URL / whitespace, not Cloudinary transforms)
  if (/\s\d+[wx]\b/.test(trimmed)) {
    const candidates = trimmed
      .split(/,\s*(?=(?:https?:|\/\/|\/))/)
      .map((part) => {
        const tokens = part.trim().replace(/,$/, "").split(/\s+/);
        const url = tokens[0] ?? "";
        const desc = tokens[1] ?? "";
        const score = desc.endsWith("w")
          ? parseFloat(desc) || 0
          : desc.endsWith("x")
            ? (parseFloat(desc) || 1) * 1000
            : 0;
        return { url, score };
      })
      .filter((c) => Boolean(c.url) && !isPlaceholderImageUrl(c.url))
      .sort((a, b) => b.score - a.score);
    trimmed = candidates[0]?.url ?? "";
    if (!trimmed) return undefined;
  } else if (trimmed.includes(", http")) {
    const parts = trimmed
      .split(/,\s+/)
      .map((p) => p.trim().split(/\s+/)[0])
      .filter((u) => Boolean(u) && !isPlaceholderImageUrl(u));
    trimmed = parts[parts.length - 1] ?? parts[0] ?? "";
    if (!trimmed) return undefined;
  }
  if (trimmed.startsWith("//")) {
    trimmed = `https:${trimmed}`;
  }
  try {
    let resolved = new URL(trimmed, baseUrl).toString();
    if (!resolved.startsWith("http://") && !resolved.startsWith("https://")) {
      return undefined;
    }
    // Mesmo teto do blueprint (BlueprintImageUrlSchema): URL maior derrubaria a validação
    if (resolved.length > MAX_IMAGE_URL_LENGTH) {
      return undefined;
    }
    if (isPlaceholderImageUrl(resolved)) {
      return undefined;
    }
    // Upgrade small Nuvemshop thumbnails (-240-0, -320-0, -480-0) to higher resolution while keeping query string
    if (/mitiendanube\.com/i.test(resolved)) {
      resolved = resolved.replace(/-(?:240|320|480)-0\.(webp|jpg|jpeg|png)(\?.*)?$/i, "-1024-1024.$1$2");
    }
    // Loja Integrada: a vitrine usa miniatura /300x300/ de produto; o CDN serve o tamanho pedido
    if (/^https:\/\/cdn\.awsli\.com\.br\//i.test(resolved)) {
      resolved = resolved.replace(
        /^(https:\/\/cdn\.awsli\.com\.br)\/(?:[1-4]\d{2}|\d{2})x(?:[1-4]\d{2}|\d{2})\/(\d+\/\d+\/produto\/)/i,
        `$1/${AWSLI_PRODUCT_SIZE}/$2`
      );
    }
    return resolved;
  } catch {
    return undefined;
  }
}

/**
 * Passa todas as URLs de imagem da extração por resolveAssetUrl: o DOM ao vivo
 * (img.currentSrc / img.src) entrega data:, blob: e URLs gigantes que o blueprint
 * rejeitaria. Logo/favicon inválidos somem, banners inválidos saem da lista e
 * imagens de produto inválidas viram "". Exportada para testes.
 */
export function normalizeExtractedImageUrls(store: ExtractedStoreData, baseUrl: string): void {
  store.logoUrl = resolveAssetUrl(store.logoUrl, baseUrl);
  store.faviconUrl = resolveAssetUrl(store.faviconUrl, baseUrl);
  store.banners = store.banners.flatMap((b) => {
    const imageUrl = resolveAssetUrl(b.imageUrl, baseUrl);
    return imageUrl ? [{ ...b, imageUrl }] : [];
  });
  store.categories = store.categories.map((c) => ({ ...c, imageUrl: resolveAssetUrl(c.imageUrl, baseUrl) }));
  store.products = store.products.map((p) => ({
    ...p,
    imageUrl: resolveAssetUrl(p.imageUrl, baseUrl) ?? "",
    images: p.images.flatMap((img) => {
      const resolved = resolveAssetUrl(img, baseUrl);
      return resolved ? [resolved] : [];
    }),
  }));
}

const LAZY_IMG_ATTRS = [
  "data-src",
  "data-lazy",
  "data-lazy-src",
  "data-original",
  "data-ll-src",
  "data-flickity-lazyload",
  "data-splide-lazy",
  "data-zoom-image",
  "data-image",
  "data-srcset",
  "srcset",
  "src",
] as const;

function extractBestImgUrl(
  $: cheerio.CheerioAPI,
  containerOrImg: ReturnType<cheerio.CheerioAPI>,
  baseUrl: string
): string | undefined {
  if (containerOrImg.closest("template, script").length > 0) return undefined;
  const imgEl = containerOrImg.is("img") ? containerOrImg : containerOrImg.find("img").first();
  if (!imgEl.length || imgEl.closest("template, script").length > 0) return undefined;

  const candidates: Array<string | undefined> = [];
  const picture = imgEl.closest("picture");
  if (picture.length > 0) {
    candidates.push(picture.find("source.src-desktop").attr("data-srcset"));
    candidates.push(picture.find("source.src-desktop").attr("srcset"));
    picture.find('source[media*="min-width"]').each((_, srcEl) => {
      candidates.push($(srcEl).attr("data-srcset"));
      candidates.push($(srcEl).attr("srcset"));
    });
    picture.find("source").each((_, srcEl) => {
      candidates.push($(srcEl).attr("data-srcset"));
      candidates.push($(srcEl).attr("srcset"));
    });
  }

  for (const attr of LAZY_IMG_ATTRS) {
    candidates.push(imgEl.attr(attr));
  }

  for (const raw of candidates) {
    const resolved = resolveAssetUrl(raw, baseUrl);
    if (resolved) return resolved;
  }
  return undefined;
}

/** Texto visível do elemento, sem o conteúdo de svg/style/script (ícones com <style> embutido sujam o rótulo). */
function visibleText(el: ReturnType<cheerio.CheerioAPI>): string {
  const clone = el.clone();
  clone.find("svg, style, script, noscript, template").remove();
  return clone.text().replace(/\s+/g, " ").trim();
}

/**
 * Melhor imagem de fundo (style inline) dentro do elemento. Temas usam o mesmo bloco em
 * vários tamanhos (ex.: /400x400/ e /1024x1024/): fica o de maior dimensão na URL.
 */
function extractBestBackgroundUrl(
  $: cheerio.CheerioAPI,
  container: ReturnType<cheerio.CheerioAPI>,
  baseUrl: string
): string | undefined {
  const best = { url: undefined as string | undefined, score: 0 };
  container
    .find("[style*='background']")
    .addBack("[style*='background']")
    .each((_, el) => {
      const style = $(el).attr("style") ?? "";
      const match = style.match(/url\(\s*["']?([^"')]+)["']?\s*\)/i);
      const url = resolveAssetUrl(match?.[1], baseUrl);
      if (!url || isNonContentAssetUrl(url)) return;
      const dims = url.match(/\/(\d{2,4})x(\d{0,4})\//);
      const score = dims ? Number(dims[1]) * Math.max(Number(dims[2]) || Number(dims[1]), 1) : 1;
      if (score > best.score) {
        best.url = url;
        best.score = score;
      }
    });
  return best.url;
}

function extractProductsFromJsonLd($: cheerio.CheerioAPI, baseUrl: string): ExtractedProduct[] {
  const products: ExtractedProduct[] = [];
  const seen = new Set<string>();

  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).html();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson);
      const queue: unknown[] = Array.isArray(parsed) ? [...parsed] : [parsed];

      while (queue.length > 0) {
        const node = queue.shift();
        if (!node || typeof node !== "object") continue;
        const record = node as Record<string, unknown>;

        if (Array.isArray(record["@graph"])) {
          queue.push(...record["@graph"]);
        }
        if (record["@type"] === "ItemList" && Array.isArray(record["itemListElement"])) {
          for (const item of record["itemListElement"]) {
            if (item && typeof item === "object") {
              const itemRec = item as Record<string, unknown>;
              queue.push(itemRec.item ?? itemRec);
            }
          }
        }

        const nodeType = String(record["@type"] ?? "").toLowerCase();
        if (nodeType === "product" || nodeType.includes("product")) {
          const title = String(record["name"] ?? "").trim();
          const offersRaw = Array.isArray(record["offers"]) ? record["offers"][0] : record["offers"];
          const offers = offersRaw && typeof offersRaw === "object" ? (offersRaw as Record<string, unknown>) : {};
          const price = parseBrlPrice(
            (offers["price"] ?? offers["lowPrice"] ?? record["price"]) as string | number | undefined
          );
          const rawImages = Array.isArray(record["image"]) ? record["image"] : record["image"] ? [record["image"]] : [];
          const images = rawImages
            .map((item) => {
              const str =
                typeof item === "string"
                  ? item
                  : item && typeof item === "object"
                    ? String((item as Record<string, unknown>)["url"] ?? "")
                    : "";
              return resolveAssetUrl(str, baseUrl);
            })
            .filter((u): u is string => Boolean(u));
          const imageUrl = images[0];
          const productUrl = resolveAssetUrl(String(record["url"] ?? offers["url"] ?? ""), baseUrl);
          const catName = String(record["category"] ?? "Destaques");

          if (title && imageUrl && price && !seen.has(title.toLowerCase())) {
            seen.add(title.toLowerCase());
            products.push({
              id: `prod-ld-${products.length + 1}`,
              title,
              price,
              imageUrl,
              images: images.slice(0, 5),
              productUrl,
              category: catName,
              categories: [catName],
              description: typeof record["description"] === "string" ? record["description"].slice(0, 260) : undefined,
            });
          }
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  return products;
}

/** Sublistas de menu (dropdown/megamenu). Exclui o item pai marcado "has-dropdown"/"has-submenu". */
const NAV_SUBMENU_SELECTOR =
  "[class*='mega']:not([class*='has-']), [class*='submenu']:not([class*='has-']), [class*='dropdown']:not([class*='has-']), .categoriesList--sub";

/** Subcategoria lida do menu da loja de origem (só 1 nível). */
export interface ExtractedNavChild {
  label: string;
  href: string;
}

/**
 * Categoria extraída com as subcategorias do menu, quando ele é aninhado.
 * `children` fica fora do ExtractedStoreDataSchema (blueprint.ts): o fluxo de geração passa o
 * objeto direto ao architect, mas um safeParse do schema (reanálise) descarta o campo.
 */
export type ExtractedCategoryWithChildren = ExtractedStoreData["categories"][number] & {
  children?: ExtractedNavChild[];
};

/**
 * Estilo do cabeçalho de origem lido além dos tokens do schema. Mesma ressalva de `children`:
 * some num safeParse do ExtractedStoreDataSchema.
 */
export interface ExtractedHeaderStyleTokens {
  /** `position` computado do cabeçalho (static, relative, sticky, fixed, absolute). */
  headerPosition?: string;
  /** Cor do texto dos links de 1º nível do menu. */
  navLinkForeground?: string;
  /** text-transform computado dos links de 1º nível. */
  navLinkTransform?: string;
  /** font-size computado dos links de 1º nível, em px. */
  navLinkFontSizePx?: number;
  /** Tamanho renderizado do logo no desktop, em px. */
  logoWidthPx?: number;
  logoHeightPx?: number;
}

export type ExtractedTokensWithHeaderStyle = ExtractedStoreData["tokens"] & ExtractedHeaderStyleTokens;

/** Máximo de subcategorias por categoria. */
export const MAX_NAV_CHILDREN = 8;

/** Contêineres de submenu dentro do <li> da categoria. */
const NAV_CHILD_CONTAINER_SELECTOR =
  "ul, .categoriesList--sub, .dropdown-menu, [class*='submenu'], [class*='mega'], [class*='dropdown-content']";

/** Links "ver todos" de submenu repetem a categoria pai. */
const NAV_SEE_ALL_REGEX = /^(ver|veja|mostrar)\s+(tod[oa]s?|tudo|mais)\b/i;

/**
 * Subcategorias (1 nível) de um link de 1º nível do menu. Procura o submenu dentro do <li> do
 * link (`ul ul`, `.categoriesList--sub`, `.dropdown-menu`, megamenu) ou no elemento apontado por
 * `aria-controls` de um link `[aria-haspopup]`. Itens de 2º nível ou mais (li dentro de li do
 * submenu) são ignorados.
 */
export function extractNavChildren(
  $: cheerio.CheerioAPI,
  anchor: ReturnType<cheerio.CheerioAPI>,
  sourceUrl: string,
  parentLabel: string
): ExtractedNavChild[] {
  const item = anchor.closest("li");
  const containers: ReturnType<cheerio.CheerioAPI>[] = [];
  if (item.length > 0) {
    const inner = item.find(NAV_CHILD_CONTAINER_SELECTOR).first();
    if (inner.length > 0) containers.push(inner);
  }
  const controls = anchor.attr("aria-controls")?.trim();
  if (containers.length === 0 && controls && /^[\w-]+$/.test(controls)) {
    const target = $(`#${controls}`);
    if (target.length > 0) containers.push(target.first());
  }
  if (containers.length === 0 && anchor.attr("aria-haspopup")) {
    const sibling = anchor.nextAll(NAV_CHILD_CONTAINER_SELECTOR).first();
    if (sibling.length > 0) containers.push(sibling);
  }

  const children: ExtractedNavChild[] = [];
  const seen = new Set<string>([parentLabel.toLowerCase()]);
  for (const container of containers) {
    container.find("a[href]").each((_, el) => {
      if (children.length >= MAX_NAV_CHILDREN) return false;
      const link = $(el);
      if (link.is(anchor)) return;
      // Só o 1º nível do submenu: um <li> que já está dentro de outro <li> do submenu é neto.
      const liDepth = link.parents("li").length - container.parents("li").length;
      if (liDepth > 1) return;
      const label = visibleText(link) || link.attr("title")?.trim() || "";
      const href = link.attr("href") ?? "#";
      if (!isUsefulNavLink(label, href) || NAV_SEE_ALL_REGEX.test(label)) return;
      const key = label.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      children.push({ label, href: resolveAssetUrl(href, sourceUrl) ?? "#" });
    });
  }
  return children;
}

/**
 * Link dentro de sublista de dropdown/megamenu. O próprio link (`a.dropdown-toggle`) e o <li>
 * dele (item pai `li.dropdown`) não contam: são a categoria de 1º nível.
 */
function isInsideNavSubmenu(anchor: ReturnType<cheerio.CheerioAPI>): boolean {
  const ownItem = anchor.closest("li").get(0);
  return anchor.parents(NAV_SUBMENU_SELECTOR).filter((_, node) => node !== ownItem).length > 0;
}

/** Um link num <li> que está dentro de outro <li> é item de submenu, não categoria de 1º nível. */
function isNestedNavItem(anchor: ReturnType<cheerio.CheerioAPI>): boolean {
  const item = anchor.closest("li");
  return item.length > 0 && item.parent().closest("li").length > 0;
}

/** Cor do style inline (`color: #xxx`) de um link do menu, se houver. */
function inlineColor(anchor: ReturnType<cheerio.CheerioAPI>): string | undefined {
  const style = anchor.attr("style") ?? "";
  const match = style.match(/(?:^|;)\s*color\s*:\s*([^;!]+)/i);
  return match?.[1]?.trim() || undefined;
}

/** Valor mais frequente (empate: o primeiro visto). */
function mostFrequent(values: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | undefined;
  let bestCount = 0;
  for (const [v, c] of counts) {
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

/**
 * Junta as subcategorias da leitura estática (cheerio) às categorias lidas no DOM vivo,
 * casando pelo rótulo.
 */
export function mergeNavChildren(
  target: ExtractedCategoryWithChildren[],
  source: ExtractedCategoryWithChildren[]
): ExtractedCategoryWithChildren[] {
  const byLabel = new Map(
    source
      .filter((c) => c.children && c.children.length > 0)
      .map((c) => [c.label.toLowerCase(), c.children as ExtractedNavChild[]])
  );
  return target.map((c) => {
    const children = byLabel.get(c.label.toLowerCase());
    return children && !(c.children && c.children.length > 0) ? { ...c, children } : c;
  });
}

function isUsefulNavLink(label: string, href: string): boolean {
  if (label.length < 2 || label.length > 34) return false;
  if (/login|entrar|cadastr|minha conta|carrinho|sacola|rastrear|buscar|pesquisar|whatsapp/i.test(label)) {
    return false;
  }
  if (/^javascript:|^mailto:|^tel:|account|login|cart|checkout|wishlist/i.test(href)) {
    return false;
  }
  return true;
}

function collectBannersFromSelector(
  $: cheerio.CheerioAPI,
  selector: string,
  slot: ExtractedBanner["slot"],
  sourceUrl: string,
  logoUrl: string | undefined,
  seen: Set<string>,
  limit: number
): ExtractedBanner[] {
  const result: ExtractedBanner[] = [];
  $(selector).each((_, el) => {
    if (result.length >= limit) return;
    const node = $(el);
    if (node.closest("template, script").length > 0) return;
    const imageUrl = extractBestImgUrl($, node, sourceUrl);
    if (
      !imageUrl ||
      seen.has(imageUrl) ||
      imageUrl === logoUrl ||
      isNonContentAssetUrl(imageUrl)
    ) {
      return;
    }
    const imgEl = node.is("img") ? node : node.find("img").first();
    seen.add(imageUrl);
    const parentLink = imgEl.length ? imgEl.closest("a") : node.closest("a");
    const alt = imgEl.attr("alt")?.trim() || parentLink.attr("aria-label")?.trim() || parentLink.attr("title")?.trim();
    const label =
      node.find("h3, h4, span, p").first().text().replace(/\s+/g, " ").trim() || alt;
    result.push({
      imageUrl,
      alt,
      href: resolveAssetUrl(parentLink.attr("href"), sourceUrl),
      slot,
      label: label && label.length <= 48 ? label : undefined,
    });
  });
  return result;
}

/** Preço atual do card, em ordem de prioridade. */
const CARD_PRICE_SELECTORS = [
  ".js-price-display",
  ".product_card_price_now",
  ".preco-promocional",
  ".preco-venda",
  ".price",
  ".product-price",
  "[class*='price_now']",
  "[class*='price-current']",
  "[class*='sale-price']",
  "[class*='price']:not([class*='compare']):not([class*='old'])",
] as const;

/** Preço "de" (riscado) do card, em ordem de prioridade. */
const CARD_COMPARE_PRICE_SELECTORS = [
  ".js-compare-price-display",
  ".product_card_price_old",
  ".preco-cheio",
  ".compare-price",
  ".old-price",
  "del",
  "s",
  "[class*='compare']",
  "[class*='old']",
] as const;

export function extractStoreFromHtml(html: string, sourceUrl: string): ExtractedStoreData {
  const $ = cheerio.load(html);
  const detectedPlatform = detectPlatform(html);

  const ogSiteName = $('meta[property="og:site_name"]').attr("content")?.trim();
  const titleText = $("title").first().text().trim();
  const storeName =
    ogSiteName ||
    titleText.split(/[|\-–—•:]/)[0]?.trim() ||
    new URL(sourceUrl).hostname.replace(/^www\./, "");

  const description =
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[property="og:description"]').attr("content")?.trim();

  const faviconHref =
    $('link[rel="icon"]').attr("href") ||
    $('link[rel="shortcut icon"]').attr("href") ||
    $('link[rel="apple-touch-icon"]').attr("href");
  const faviconUrl = resolveAssetUrl(faviconHref, sourceUrl);

  // Logo heuristics
  const logoSelectors = [
    ".js-logo-container img",
    ".header_logo img",
    "header .logo img",
    "header [class*='logo'] img",
    ".header-logo img",
    "a[class*='logo'] img",
    "header a[href='/'] img",
    "header img",
  ];
  let logoUrl: string | undefined;
  for (const sel of logoSelectors) {
    const el = $(sel).first();
    const resolved = el.length ? extractBestImgUrl($, el, sourceUrl) : undefined;
    if (
      resolved &&
      !/flag|bandeira|badges?|selos?|(?:^|[/_.-])whatsapp[-_.]?(?:icon|btn|button|logo|float|widget)|(?:^|[/_.-])(?:pix|visa|mastercard|hipercard|elo)(?:$|[/_.-])/i.test(
        resolved
      )
    ) {
      logoUrl = resolved;
      break;
    }
  }
  if (!logoUrl) {
    logoUrl = resolveAssetUrl($('meta[property="og:image"]').attr("content"), sourceUrl) ?? faviconUrl;
  }

  // Categories from nav (supports classic nav, modern Nuvemshop, and Loja Integrada)
  const categories: ExtractedCategoryWithChildren[] = [];
  const seenCats = new Set<string>();
  const navLinkColors: string[] = [];
  const pushCategory = (a: ReturnType<cheerio.CheerioAPI>, label: string, href: string) => {
    seenCats.add(label.toLowerCase());
    const children = extractNavChildren($, a, sourceUrl, label);
    categories.push({
      label,
      href: resolveAssetUrl(href, sourceUrl) ?? "#",
      ...(children.length > 0 ? { children } : {}),
    });
    const color = inlineColor(a);
    if (color) navLinkColors.push(color);
  };
  const navSelectors = [
    ".header_nav_link",
    ".header [class*='nav_link']",
    "header [class*='nav_link']",
    "header nav a",
    ".header nav a",
    ".js-nav-list-link",
    ".site-nav__link--main",
    ".nav-desktop a",
    ".menu > li > a",
    ".menu.superior .nivel-um > li > a",
    "nav[role='navigation'] a",
    "header a[href]",
    ".header a[href]",
  ];
  // Tema Irroba: menu principal fica em nav#menu, fora do <header>
  $("nav#menu ul.navbar-nav > li.li-category > a").each((_, el) => {
    if (categories.length >= 9) return;
    const a = $(el);
    if (a.closest(".mobile-store-informations, .visible-xs").length > 0) return;
    const label = (a.text().replace(/\s+/g, " ").trim() || a.attr("title")?.trim() || "").trim();
    const href = a.attr("href") ?? "#";
    if (isUsefulNavLink(label, href) && !seenCats.has(label.toLowerCase())) {
      pushCategory(a, label, href);
    }
  });
  for (const sel of categories.length >= 4 ? [] : navSelectors) {
    $(sel).each((_, el) => {
      if (categories.length >= 9) return;
      // Skip links inside dropdown megamenu sublists when primary links exist
      // (o <li> pai "has-dropdown"/"has-submenu" é o item principal, não a sublista)
      if (isInsideNavSubmenu($(el))) {
        return;
      }
      // Menu aninhado sem classe de submenu (`ul ul`): o item de dentro vira subcategoria
      if (isNestedNavItem($(el))) return;
      const label = visibleText($(el));
      const href = $(el).attr("href") ?? "#";
      if (isUsefulNavLink(label, href) && !seenCats.has(label.toLowerCase())) {
        pushCategory($(el), label, href);
      }
    });
    if (categories.length >= 4) break;
  }

  // Cor dos links do menu: a mais comum no style inline dos links de 1º nível
  const navLinkForeground = mostFrequent(navLinkColors);

  // Announcement bar text
  const announcementText =
    $(
      "[class*='announcement'], [class*='topbar'], [class*='overline'], [class*='promo-bar'], [data-store='header-advertising']"
    )
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || undefined;

  // Section headings in main
  const sectionHeadings: string[] = [];
  const seenHeadings = new Set<string>();
  $("main h1, main h2, [data-store] h2").each((_, el) => {
    if (sectionHeadings.length >= 10) return;
    if ($(el).closest(".product_card, .js-item-product, .product-item, .product-card").length > 0) {
      return;
    }
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text.length >= 3 && text.length <= 80 && !seenHeadings.has(text.toLowerCase())) {
      seenHeadings.add(text.toLowerCase());
      sectionHeadings.push(text);
    }
  });

  // Tema Irroba: títulos de vitrine (.heading_title ao lado de .product_module)
  $(".heading_title").each((_, el) => {
    if (sectionHeadings.length >= 10) return;
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (text.length >= 3 && text.length <= 80 && !seenHeadings.has(text.toLowerCase())) {
      seenHeadings.add(text.toLowerCase());
      sectionHeadings.push(text);
    }
  });

  // Banners by slot
  const seenBanners = new Set<string>();
  // Tema Irroba / banners carrossel principal
  const irrobaHero: ExtractedBanner[] = [];
  $(".banner-v2.banner-carousel .item, .bannerModule .item, #slideshow .item, .full-banner .item").each((_, el) => {
    if (irrobaHero.length >= 3) return;
    const item = $(el);
    if (item.closest("template, script").length > 0) return;
    const link = item.find("a").first();
    const img = item.find("picture img, img").first();
    const imageUrl = extractBestImgUrl($, item, sourceUrl);
    if (!imageUrl || seenBanners.has(imageUrl) || imageUrl === logoUrl || isNonContentAssetUrl(imageUrl)) return;
    seenBanners.add(imageUrl);
    const alt = link.attr("aria-label")?.trim() || img.attr("alt")?.trim() || undefined;
    const rawHref = link.attr("href");
    irrobaHero.push({
      imageUrl,
      alt,
      href: rawHref && rawHref !== "#" ? resolveAssetUrl(rawHref, sourceUrl) : undefined,
      slot: "hero",
      label: alt && alt.length <= 48 ? alt : undefined,
    });
  });
  const heroBanners = [
    ...irrobaHero,
    ...collectBannersFromSelector(
      $,
      "[data-store='home-hero'] img, .js-home-slider img, .hero-slider img, [class*='hero'] img, .secao-banners .flexslider .slides li",
      "hero",
      sourceUrl,
      logoUrl,
      seenBanners,
      Math.max(0, 3 - irrobaHero.length)
    ),
  ];
  if (heroBanners.length === 0) {
    heroBanners.push(
      ...collectBannersFromSelector(
        $,
        ".swiper-slide img, .slider img, main section:first-of-type img",
        "hero",
        sourceUrl,
        logoUrl,
        seenBanners,
        3
      )
    );
  }

  const slimBanners = collectBannersFromSelector(
    $,
    "[data-store*='slim'] img, [class*='banner-slim'] img, [class*='slim-banner'] img, .banner.tarja",
    "slim",
    sourceUrl,
    logoUrl,
    seenBanners,
    2
  );

  const moodBanners = collectBannersFromSelector(
    $,
    ".banner-v2.banner-grid .image a, [data-store*='mood'] a, [class*='mood'] a, [class*='mosaic'] a, [class*='banner-categories'] a",
    "mood",
    sourceUrl,
    logoUrl,
    seenBanners,
    4
  );

  // Shopify/CartPanda (tema Debut): blocos de coleção com a foto em background-image inline
  $(".collection-grid-item").each((_, el) => {
    if (moodBanners.length >= 4) return;
    const tile = $(el);
    if (tile.closest("template, script, header, nav, footer").length > 0) return;
    const imageUrl = extractBestBackgroundUrl($, tile, sourceUrl) ?? extractBestImgUrl($, tile, sourceUrl);
    if (!imageUrl || seenBanners.has(imageUrl) || imageUrl === logoUrl || isNonContentAssetUrl(imageUrl)) return;
    seenBanners.add(imageUrl);
    const link = tile.is("a") ? tile : tile.find("a[href]").first();
    const label = visibleText(tile.find("[class*='title']").first()) || link.attr("title")?.trim() || undefined;
    moodBanners.push({
      imageUrl,
      alt: label,
      href: resolveAssetUrl(link.attr("href"), sourceUrl),
      slot: "mood",
      label: label && label.length <= 48 ? label : undefined,
    });
  });

  const secondaryBanners = collectBannersFromSelector(
    $,
    "[data-store*='banner-full'] img, [class*='banner-full'] img, [class*='secondary-banner'] img, .banner.cheio",
    "secondary",
    sourceUrl,
    logoUrl,
    seenBanners,
    2
  );

  const benefitsBanners = collectBannersFromSelector(
    $,
    "[data-store*='benefit'] img, .benefits_image, [class*='benefit'] img, [class*='vantagen'] img, [class*='regua'] img",
    "benefits",
    sourceUrl,
    logoUrl,
    seenBanners,
    8
  );

  const banners: ExtractedBanner[] = [
    ...heroBanners,
    ...slimBanners,
    ...moodBanners,
    ...secondaryBanners,
    ...benefitsBanners,
  ];

  // Products: combine JSON-LD + embedded JSON product scripts + DOM cards
  const products = extractProductsFromJsonLd($, sourceUrl);
  const seenProducts = new Set(products.map((p) => p.title.toLowerCase()));

  $('script[type="application/json"]').each((_, el) => {
    if (products.length >= 16) return;
    const raw = $(el).html()?.trim();
    if (!raw || !raw.startsWith("{")) return;
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const title = typeof obj.name === "string" ? obj.name.trim() : "";
      const price = parseBrlPrice(
        (obj.price_short ?? obj.price ?? obj.promotional_price) as string | number | undefined
      );
      const compareAtPrice = parseBrlPrice(
        (obj.compare_at_price_short ?? obj.compare_at_price) as string | number | undefined
      );
      const mediaList = Array.isArray(obj.media) ? (obj.media as Array<Record<string, unknown>>) : [];
      const images = mediaList
        .map((m) => resolveAssetUrl(typeof m?.url === "string" ? m.url : undefined, sourceUrl))
        .filter((u): u is string => Boolean(u));
      if (images.length === 0 && typeof obj.image === "string") {
        const single = resolveAssetUrl(obj.image, sourceUrl);
        if (single) images.push(single);
      }
      const imageUrl = images[0];
      const productUrl = resolveAssetUrl(typeof obj.url === "string" ? obj.url : undefined, sourceUrl);

      if (title && imageUrl && price && !seenProducts.has(title.toLowerCase())) {
        seenProducts.add(title.toLowerCase());
        const matchedCats = categories
          .filter((c) => title.toLowerCase().includes(c.label.toLowerCase().replace(/s$/, "")))
          .map((c) => c.label);
        const primaryCat = matchedCats[0] ?? categories[0]?.label ?? "Destaques";
        products.push({
          id: `prod-json-${products.length + 1}`,
          title: title.slice(0, 120),
          price,
          compareAtPrice: compareAtPrice && compareAtPrice > price ? compareAtPrice : undefined,
          imageUrl,
          images: images.slice(0, 5),
          productUrl,
          category: primaryCat,
          categories: matchedCats.length > 0 ? matchedCats : [primaryCat],
        });
      }
    } catch {
      // ignore non-product JSON scripts
    }
  });

  // Tema Irroba: cards .product-thumb (dentro de .product-itens-list)
  $(".product-thumb").each((_, el) => {
    if (products.length >= 16) return;
    const card = $(el);
    const nameLink = card.find("h3.list_product_name a").first();
    const title = (
      nameLink.find("span").first().text().replace(/\s+/g, " ").trim() ||
      nameLink.attr("title")?.trim() ||
      ""
    ).trim();
    const price = parseBrlPrice(card.find(".caption p.price, .caption .price-new, .caption .price").first().text());
    const compareAtPrice = parseBrlPrice(card.find(".caption .price-old, .caption del, .caption s").first().text());
    const imgEl = card.find(".image img").first();
    const imageUrl = extractBestImgUrl($, imgEl, sourceUrl);
    const auxUrl = resolveAssetUrl(imgEl.attr("data-aux-src"), sourceUrl);
    const productUrl = resolveAssetUrl(
      card.find(".image a[href]").first().attr("href") || nameLink.attr("href"),
      sourceUrl
    );
    const badge = card.find(".label-product").first().text().replace(/\s+/g, " ").trim() || undefined;
    const sizes = Array.from(
      new Set(
        card
          .find(".product-sizes .size-name")
          .map((_, s) => $(s).text().replace(/\s+/g, " ").trim())
          .get()
          .filter(Boolean)
      )
    );
    if (!title || title.length <= 2 || !imageUrl || !price || seenProducts.has(title.toLowerCase())) return;
    seenProducts.add(title.toLowerCase());
    const matchedCats = categories
      .filter((c) => title.toLowerCase().includes(c.label.toLowerCase().replace(/s$/, "")))
      .map((c) => c.label);
    const primaryCat = matchedCats[0] ?? categories[0]?.label ?? "Destaques";
    products.push({
      id: `prod-dom-${products.length + 1}`,
      title: title.slice(0, 120),
      price,
      compareAtPrice: compareAtPrice && compareAtPrice > price ? compareAtPrice : undefined,
      imageUrl,
      images: auxUrl && auxUrl !== imageUrl ? [imageUrl, auxUrl] : [imageUrl],
      productUrl,
      category: primaryCat,
      categories: matchedCats.length > 0 ? matchedCats : [primaryCat],
      badge: badge && badge.length <= 40 ? badge : undefined,
      sizes: sizes.length > 0 ? sizes.slice(0, 12) : undefined,
    });
  });

  const firstTextBySelector = (
    card: ReturnType<cheerio.CheerioAPI>,
    selectors: readonly string[],
    skipStruck: boolean
  ): string => {
    for (const sel of selectors) {
      const hit = card
        .find(sel)
        .filter((_, el) => !skipStruck || $(el).closest("s, del, strike").length === 0)
        .filter((_, el) => parseBrlPrice($(el).text()) !== undefined)
        .first();
      if (hit.length) return hit.text();
    }
    return "";
  };

  const cardSelectors = [
    ".js-item-product",
    ".product_card",
    ".item-product",
    ".product-item",
    ".product-card",
    ".product-block",
    ".listagem-item",
    "li.product",
    ".grid-item",
    // Shopify (tema Debut) e CartPanda
    ".grid-view-item",
    "[class*='product-card']",
    "[class*='product_card']",
    "[class*='product-item']",
  ];

  for (const sel of cardSelectors) {
    $(sel).each((_, el) => {
      if (products.length >= 16) return;
      const card = $(el);
      const title =
        card
          .find(
            ".js-item-name, .product_card_name, .item-name, .product-title, .product-name, .nome-produto, h2, h3, h4, [class*='title'], [class*='name']"
          )
          .first()
          .text()
          .replace(/\s+/g, " ")
          .trim() || card.find("a").attr("title")?.trim();

      // Por prioridade de seletor (não pela ordem no HTML): na Loja Integrada o preço antigo
      // riscado (<s class="preco-venda">) vem antes do promocional
      const priceText = firstTextBySelector(card, CARD_PRICE_SELECTORS, true);
      const compareText = firstTextBySelector(card, CARD_COMPARE_PRICE_SELECTORS, false);

      const price = parseBrlPrice(priceText) ?? parseBrlPrice(card.text());
      const compareAtPrice = parseBrlPrice(compareText);

      const cardImgs = card.find("img");
      const imageUrl = extractBestImgUrl($, cardImgs.first(), sourceUrl);
      // Segunda foto do card (troca no hover), quando houver
      const hoverUrl = cardImgs
        .slice(1, 4)
        .toArray()
        .map((img) => extractBestImgUrl($, $(img), sourceUrl))
        .find((u) => u && u !== imageUrl && !isNonContentAssetUrl(u));
      const productUrl = resolveAssetUrl(card.find("a").first().attr("href"), sourceUrl);

      if (title && title.length > 2 && imageUrl && price && !seenProducts.has(title.toLowerCase())) {
        seenProducts.add(title.toLowerCase());
        const matchedCats = categories
          .filter((c) => title.toLowerCase().includes(c.label.toLowerCase().replace(/s$/, "")))
          .map((c) => c.label);
        const primaryCat = matchedCats[0] ?? categories[0]?.label ?? "Destaques";
        products.push({
          id: `prod-dom-${products.length + 1}`,
          title: title.slice(0, 120),
          price,
          compareAtPrice: compareAtPrice && compareAtPrice > price ? compareAtPrice : undefined,
          imageUrl,
          images: hoverUrl ? [imageUrl, hoverUrl] : [imageUrl],
          productUrl,
          category: primaryCat,
          categories: matchedCats.length > 0 ? matchedCats : [primaryCat],
        });
      }
    });
    if (products.length >= 12) break;
  }

  // Contacts
  const whatsappHref = $('a[href*="wa.me"], a[href*="whatsapp.com"]').first().attr("href");
  const waDigits = whatsappHref?.match(/(\d{10,13})/)?.[1];
  const instagramHref = $('a[href*="instagram.com"]').first().attr("href");
  const facebookHref = $('a[href*="facebook.com"]')
    .filter((_, el) => {
      const href = $(el).attr("href") || "";
      return !/sharer|facebook\.com\/tr/i.test(href);
    })
    .first()
    .attr("href");
  const facebookResolved = resolveAssetUrl(facebookHref, sourceUrl);
  const mailtoHref = $('a[href^="mailto:"]').first().attr("href");
  const telHref = $('a[href^="tel:"]').first().attr("href");
  const rawPhone = telHref ? telHref.replace(/^tel:/i, "").trim() : undefined;
  const cleanPhone = rawPhone && rawPhone.replace(/\D/g, "").length >= 8 ? rawPhone : undefined;
  const footerText = $("footer").text() || $("body").text();
  const cnpjMatch =
    $("footer").text().match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/) ??
    footerText.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/);
  const cnpj = cnpjMatch?.[0];
  const addressRaw = $("footer address, footer [class*='address'], footer [class*='endereco']")
    .first()
    .text()
    .replace(/\s+/g, " ")
    .trim();
  const address = addressRaw.length >= 10 && addressRaw.length <= 160 ? addressRaw : undefined;

  return {
    sourceUrl,
    detectedPlatform,
    storeName,
    description,
    logoUrl,
    faviconUrl,
    tokens: {
      headerIsOverlay: false,
      ...(navLinkForeground ? { navLinkForeground } : {}),
    } as ExtractedTokensWithHeaderStyle,
    announcementText,
    sectionHeadings,
    categories,
    banners,
    products,
    contacts: {
      whatsapp: waDigits,
      instagram: instagramHref,
      email: mailtoHref?.replace(/^mailto:/i, "").split("?")[0],
      ...(facebookResolved ? { facebook: facebookResolved } : {}),
      ...(cleanPhone ? { phone: cleanPhone } : {}),
      ...(address ? { address } : {}),
      ...(cnpj ? { cnpj } : {}),
    },
  };
}

/** Teto do JSON de produtos da Shopify (16 produtos cabem com folga). */
const SHOPIFY_JSON_MAX_BYTES = 2 * 1024 * 1024;

export async function tryShopifyProductsProbe(sourceUrl: string): Promise<ExtractedProduct[]> {
  try {
    const endpoint = new URL("/products.json?limit=16", sourceUrl).toString();
    // SSRF: fetchPublic revalida cada redirect
    const res = await fetchPublic(endpoint, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res) return [];
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return [];
    }
    const data = JSON.parse(await readTextCapped(res, SHOPIFY_JSON_MAX_BYTES)) as {
      products?: Array<{
        id: number;
        title: string;
        product_type?: string;
        handle?: string;
        body_html?: string;
        images?: Array<{ src: string }>;
        variants?: Array<{ price: string; compare_at_price?: string | null }>;
      }>;
    };
    if (!Array.isArray(data.products)) return [];
    const origin = new URL(sourceUrl).origin;
    return data.products
      .map((p, idx): ExtractedProduct | null => {
        const images = (p.images ?? []).map((i) => i.src).filter(Boolean);
        const imageUrl = images[0];
        const price = parseBrlPrice(p.variants?.[0]?.price);
        if (!p.title || !imageUrl || !price) return null;
        const compareAt = parseBrlPrice(p.variants?.[0]?.compare_at_price ?? undefined);
        const cat = p.product_type || "Destaques";
        return {
          id: `prod-shp-${p.id ?? idx + 1}`,
          title: p.title,
          price,
          compareAtPrice: compareAt && compareAt > price ? compareAt : undefined,
          imageUrl,
          images: images.slice(0, 5),
          productUrl: p.handle ? `${origin}/products/${p.handle}` : undefined,
          category: cat,
          categories: [cat],
          description: p.body_html?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 260),
        };
      })
      .filter((item): item is ExtractedProduct => item !== null);
  } catch {
    return [];
  }
}

/**
 * Leitura rápida do HTML (sem navegador). SSRF: fetchPublic valida cada redirect;
 * o corpo é cortado em 5 MB. Retorna html vazio em qualquer falha.
 * Página de bloqueio (WAF/anti-bot) não vira "loja": html vazio e `blockedReason` com o motivo.
 */
export async function fetchStoreHtml(
  url: string
): Promise<{ html: string; headers: Record<string, string>; status?: number; blockedReason?: string }> {
  const headers: Record<string, string> = {};
  try {
    const res = await fetchPublic(url, {
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res) return { html: "", headers };
    const html = await readTextCapped(res);
    res.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    const blockedReason = detectAccessBlock(html, res.status) ?? undefined;
    if (blockedReason) return { html: "", headers, status: res.status, blockedReason };
    return { html, headers, status: res.status };
  } catch {
    // Playwright tenta o carregamento direto
    return { html: "", headers };
  }
}

/** A página aberta no navegador era de bloqueio (WAF/anti-bot), não a loja. */
export class StoreBlockedError extends Error {
  constructor(readonly reason: string) {
    super(`Acesso bloqueado pela loja: ${reason}`);
    this.name = "StoreBlockedError";
  }
}

/**
 * Resultado quando a loja bloqueou o HTTP e o navegador: sem produtos/imagens, com o motivo
 * em extractionWarnings. A geração segue (a proposta usa imagens de exemplo) em vez de
 * montar a proposta em cima da página de bloqueio.
 */
export function buildBlockedStoreData(sourceUrl: string, reason: string): ExtractedStoreData {
  return {
    sourceUrl,
    detectedPlatform: "Plataforma Não Identificada",
    storeName: new URL(sourceUrl).hostname.replace(/^www\./, ""),
    tokens: { headerIsOverlay: false },
    sectionHeadings: [],
    categories: [],
    banners: [],
    products: [],
    contacts: {},
    extractionWarnings: [buildBlockedWarning(reason, false)],
  };
}

export interface ExtractProgress {
  step: "fetch" | "render" | "screenshot" | "parse" | "images" | "fallback";
  message: string;
  /** 0..1 dentro da fase de extração */
  fraction: number;
}

export interface ExtractOptions {
  onProgress?: (p: ExtractProgress) => void;
  signal?: AbortSignal;
}

export async function extractStoreFromUrl(
  rawUrl: string,
  slug: string,
  options: ExtractOptions = {}
): Promise<ExtractedStoreData> {
  const { onProgress, signal } = options;
  const report = (p: ExtractProgress) => {
    try {
      onProgress?.(p);
    } catch {
      // progresso nunca deve quebrar a extração
    }
  };
  const normalizedUrl = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;
  const capturesDir = path.join(process.cwd(), "public", "captures");
  await fs.mkdir(capturesDir, { recursive: true });
  const screenshotFile = `${slug}.png`;
  // Screenshot completo em JPEG: bem menor que PNG para páginas longas
  const fullScreenshotFile = `${slug}-full.jpg`;
  const screenshotDiskPath = path.join(capturesDir, screenshotFile);
  const fullScreenshotDiskPath = path.join(capturesDir, fullScreenshotFile);
  const screenshotPublicPath = `/api/captures/${screenshotFile}`;
  const fullScreenshotPublicPath = `/api/captures/${fullScreenshotFile}`;

  // Layer 1: Fast HTTP probe
  const {
    html: fastHtml,
    headers: fastHeaders,
    blockedReason: fastBlockedReason,
  } = await fetchStoreHtml(normalizedUrl);

  const fastPlatform = fastHtml ? detectPlatform(fastHtml, fastHeaders) : "Desconhecida";

  // Layer 2: Deep Playwright render + full scroll + computed palette & banners
  let context: Awaited<ReturnType<Awaited<ReturnType<typeof getSharedBrowser>>["newContext"]>> | null = null;
  try {
    signal?.throwIfAborted();
    report({ step: "render", message: "Abrindo a loja no navegador...", fraction: 0.1 });
    const browser = await getSharedBrowser();

    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "pt-BR",
      serviceWorkers: "block",
      userAgent:
        BROWSER_USER_AGENT,
    });

    const page = await context.newPage();
    const capturedImages = new Map<string, { buf: Buffer; ct: string }>();
    const pendingCaptures: Promise<void>[] = [];
    let capturedBytes = 0;

    page.on("response", (response) => {
      if (capturedBytes >= 35_000_000) return;
      const reqType = response.request().resourceType();
      const ct = (response.headers()["content-type"] || "").toLowerCase();
      if (reqType !== "image" && !ct.startsWith("image/")) return;
      if (ct.includes("svg")) return;
      if (!response.ok()) return;
      const respUrl = response.url();
      if (!respUrl.startsWith("http://") && !respUrl.startsWith("https://")) return;

      const task = (async () => {
        try {
          const buf = await response.body();
          if (buf.length < 300 || buf.length > 3_500_000) return;
          if (capturedBytes + buf.length > 35_000_000) return;
          capturedImages.set(respUrl, { buf, ct });
          capturedBytes += buf.length;
        } catch {
          // Ignore streamed or aborted responses
        }
      })();
      pendingCaptures.push(task);
    });

    await installSsrfGuard(page);
    const navResponse = await gotoPublic(page, normalizedUrl, { waitUntil: "domcontentloaded", timeout: 22000 });
    await page.waitForTimeout(2000);

    // Full-page progressive scroll to trigger all lazy-loaded banners, shelves, and footer
    await withPageTimeout(page.evaluate(async () => {
      const maxScroll = Math.min(document.body.scrollHeight || 4200, 5600);
      for (let y = 600; y <= maxScroll; y += 700) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 380));
      }
      window.scrollTo(0, 0);
    }));
    await page.waitForTimeout(900);

    // Página de bloqueio (WAF/anti-bot) não vira proposta nem screenshot de referência
    const browserBlockedReason = detectAccessBlock(await page.content(), navResponse?.status());
    if (browserBlockedReason) throw new StoreBlockedError(browserBlockedReason);

    await page.screenshot({ path: screenshotDiskPath, fullPage: false });
    await page
      .screenshot({ path: fullScreenshotDiskPath, fullPage: true, type: "jpeg", quality: 80 })
      .catch(() => undefined);
    signal?.throwIfAborted();
    report({ step: "parse", message: "Screenshots capturados. Lendo produtos, banners e paleta...", fraction: 0.45 });

    const renderedHtml = await page.content();

    const domInspection = await withPageTimeout(page.evaluate(() => {
      const pickVisibleBg = (el: Element | null): string | undefined => {
        if (!el) return undefined;
        const bg = getComputedStyle(el).backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
        return undefined;
      };

      const bodyStyle = getComputedStyle(document.body);
      const bodyBackground = pickVisibleBg(document.body) ?? pickVisibleBg(document.documentElement);
      const headerEl = document.querySelector("header, .header, [class*='site-header']");
      const headerStyle = headerEl ? getComputedStyle(headerEl) : null;
      const headerIsOverlay = headerStyle
        ? headerStyle.position === "fixed" || headerStyle.position === "absolute"
        : false;

      // Announcement / Topbar sampling
      const announcementEl = document.querySelector(
        "[class*='announcement'], [class*='topbar'], [class*='overline'], [class*='promo-bar'], [data-store='header-advertising']"
      );
      const announcementBg = pickVisibleBg(announcementEl);
      const announcementFg = announcementEl ? getComputedStyle(announcementEl).color : undefined;
      const announcementText = announcementEl?.textContent?.replace(/\s+/g, " ").trim().slice(0, 120);

      // Alternating section surface color & benefits section background
      const benefitsSectionEl = document.querySelector(
        "[data-store*='benefit'], .home_benefits, .benefits, [class*='benefits-bar'], [class*='vantagens']"
      );
      const benefitsBackground =
        pickVisibleBg(benefitsSectionEl) ??
        pickVisibleBg(benefitsSectionEl?.parentElement ?? null);

      let surfaceBackground: string | undefined = benefitsBackground;
      if (!surfaceBackground) {
        const sections = Array.from(
          document.querySelectorAll("main > section, main > div, [data-store]")
        );
        for (const sec of sections) {
          const bg = pickVisibleBg(sec);
          if (bg && bg !== bodyBackground) {
            surfaceBackground = bg;
            break;
          }
        }
      }

      // Footer colors
      const footerEl = document.querySelector("footer");
      const footerBackground = pickVisibleBg(footerEl);
      const footerForeground = footerEl ? getComputedStyle(footerEl).color : undefined;

      const headingEl =
        document.querySelector("h1, h2, .section-title, [class*='title']") ?? document.body;
      const headingFont = getComputedStyle(headingEl).fontFamily;
      const bodyFont = bodyStyle.fontFamily;

      // Primary & secondary CTA buttons
      const ctaCandidates = Array.from(
        document.querySelectorAll(
          "a.btn-primary, button.btn-primary, .btn-buy, [class*='product_card_cta'], [class*='buy'], [class*='cta'], button[type='submit'], a.btn, button.btn"
        )
      );
      let primaryButtonBg: string | undefined;
      let primaryButtonColor: string | undefined;
      let secondaryButtonBg: string | undefined;
      let secondaryButtonColor: string | undefined;
      let borderRadiusPx: number | undefined;

      for (const btn of ctaCandidates) {
        const rect = btn.getBoundingClientRect();
        if (rect.width < 45 || rect.height < 22) continue;
        const st = getComputedStyle(btn);
        const bg = st.backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
          if (!primaryButtonBg) {
            primaryButtonBg = bg;
            primaryButtonColor = st.color;
            borderRadiusPx = parseFloat(st.borderRadius) || 0;
          } else if (bg !== primaryButtonBg && !secondaryButtonBg) {
            secondaryButtonBg = bg;
            secondaryButtonColor = st.color;
            break;
          }
        }
      }

      // Classify live rendered banner images by geometry & position (incl. hidden carousel slides & CSS backgrounds)
      const isPlaceholderDomSrc = (u: string): boolean => {
        if (!u) return true;
        if (u.startsWith("data:image/svg+xml") || u.startsWith("data:image/gif")) return true;
        if (/\$[a-z_][a-z0-9_]*|\{\{|\}\}|\$\{|%7b%7b|%24image/i.test(u)) return true;
        const noQuery = u.split("?")[0] ?? u;
        return /(?:^|[/._-])(blank|spacer|pixel|1x1|loading|loader|no[-_]?image|sem[-_]?imagem|placeholder)(?:[/._-]|$)/i.test(
          noQuery
        );
      };

      const isNonContentDomSrc = (u: string): boolean => {
        if (!u) return true;
        if (/whatsapp(?:[-_. ]|%20)?image/i.test(u)) {
          return /(?:^|[/_.-])(favicon|sprite|badges?|selos?)(?:$|[/_.-])/i.test(u);
        }
        return /(?:^|[/_.-])(icons?|logos?|favicon|sprite|badges?|selos?|bandeiras?|payments?|pagamentos?)(?:$|[/_.-])|(?:^|[/_.-])whatsapp[-_.]?(?:icon|btn|button|logo|float|widget|svg)(?:$|[/_.-])|(?:^|[/_.-])(?:pix[-_.]?(?:icon|logo)|visa|mastercard|hipercard|amex|american[-_]?express|boleto|reclame[-_.]?aqui|ebit|google[-_.]?safe|selo[-_.]?seguranca)(?:$|[/_.-])|(?:^|[/._-])(?:pix|elo)\.(?:png|webp|jpg|jpeg|svg|gif)(?:$|\?)/i.test(
          u
        );
      };

      const seenSrcs = new Set<string>();
      const classifiedBanners: Array<{
        imageUrl: string;
        alt?: string;
        href?: string;
        slot: "hero" | "slim" | "secondary" | "mood";
        label?: string;
      }> = [];

      const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("img"));
      for (const img of imgs) {
        const rawSrc =
          img.currentSrc ||
          img.getAttribute("data-src") ||
          img.getAttribute("data-lazy") ||
          img.getAttribute("data-lazy-src") ||
          img.getAttribute("data-original") ||
          img.src;
        if (!rawSrc || isPlaceholderDomSrc(rawSrc) || isNonContentDomSrc(rawSrc)) continue;
        let src = rawSrc;
        try {
          src = new URL(rawSrc, document.baseURI).toString();
        } catch {
          continue;
        }
        if (!/^https?:/i.test(src) || seenSrcs.has(src)) continue;
        if (
          img.closest(
            "header, nav, footer, template, script, noscript, [class*='cookie'], [class*='modal'], [class*='popup'], [class*='chat'], [class*='drawer'], .product_card, .js-item-product, .product-item, .product-card, .product-thumb, .listagem-item, [data-store*='benefit'], .home_benefits, .benefits"
          )
        ) {
          continue;
        }
        const rect = img.getBoundingClientRect();
        const slideContainer = img.closest(
          ".owl-item, .swiper-slide, .slick-slide, .flexslider .slides li, .banner-v2 .item, .carousel-item"
        );
        const carouselRoot = slideContainer?.closest(
          ".owl-carousel, .swiper, .swiper-container, .slick-slider, .flexslider, .banner-carousel, .carousel"
        );
        const carouselRect = carouselRoot ? carouselRoot.getBoundingClientRect() : null;
        let w = rect.width;
        let h = rect.height;
        let absTop = rect.top + window.scrollY;
        if (w < 10 && slideContainer) {
          w = img.naturalWidth || carouselRect?.width || 0;
          h = img.naturalHeight || carouselRect?.height || 0;
          if (carouselRect) {
            absTop = carouselRect.top + window.scrollY;
          }
        }
        if (w < 160 || h < 70) continue;

        const aspect = w / h;
        const linkEl = img.closest("a");
        const href = linkEl?.getAttribute("href") || undefined;
        const alt = img.alt?.trim() || linkEl?.getAttribute("aria-label")?.trim() || undefined;

        if (w >= 580 && aspect >= 3.2) {
          seenSrcs.add(src);
          classifiedBanners.push({ imageUrl: src, alt, href, slot: "slim" });
        } else if (w >= 580 && h >= 180 && absTop < 1050) {
          seenSrcs.add(src);
          classifiedBanners.push({ imageUrl: src, alt, href, slot: "hero" });
        } else if (w >= 580 && h >= 160 && absTop >= 1050) {
          seenSrcs.add(src);
          classifiedBanners.push({ imageUrl: src, alt, href, slot: "secondary" });
        } else if (w >= 180 && w <= 560 && h >= 150 && absTop >= 600) {
          seenSrcs.add(src);
          const containerText =
            linkEl?.textContent?.replace(/\s+/g, " ").trim() ||
            img.parentElement?.textContent?.replace(/\s+/g, " ").trim();
          classifiedBanners.push({
            imageUrl: src,
            alt,
            href,
            slot: "mood",
            label: containerText && containerText.length <= 42 ? containerText : alt,
          });
        }
      }

      // Inspect CSS background-image banners
      const bgContainers = Array.from(
        document.querySelectorAll<HTMLElement>(
          "[class*='banner'], [class*='hero'], [class*='slide'], [data-store*='banner'], .full-banner, .banner-v2"
        )
      );
      for (const el of bgContainers) {
        if (
          el.closest(
            "header, nav, footer, template, script, noscript, [class*='cookie'], [class*='modal'], [class*='popup'], [class*='chat'], [class*='drawer'], .product_card, .js-item-product, .product-item, .product-card, .product-thumb, .listagem-item, [data-store*='benefit'], .home_benefits, .benefits"
          )
        ) {
          continue;
        }
        const bg = getComputedStyle(el).backgroundImage;
        const urlMatch = bg && bg !== "none" ? bg.match(/url\(["']?([^"')]+)["']?\)/i) : null;
        if (!urlMatch) continue;
        const rawBgUrl = urlMatch[1]?.trim();
        if (!rawBgUrl || isPlaceholderDomSrc(rawBgUrl) || isNonContentDomSrc(rawBgUrl)) continue;
        let resolvedBg: string;
        try {
          resolvedBg = new URL(rawBgUrl, document.baseURI).toString();
        } catch {
          continue;
        }
        if (!/^https?:/i.test(resolvedBg) || seenSrcs.has(resolvedBg)) continue;
        const rect = el.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        if (w < 580 || h < 140) continue;
        const absTop = rect.top + window.scrollY;
        const aspect = w / h;
        const linkEl = el.closest("a") ?? el.querySelector("a");
        const href = linkEl?.getAttribute("href") || undefined;
        const alt =
          linkEl?.getAttribute("aria-label")?.trim() || el.getAttribute("aria-label")?.trim() || undefined;
        if (aspect >= 3.2) {
          seenSrcs.add(resolvedBg);
          classifiedBanners.push({ imageUrl: resolvedBg, alt, href, slot: "slim" });
        } else if (h >= 180 && absTop < 1050) {
          seenSrcs.add(resolvedBg);
          classifiedBanners.push({ imageUrl: resolvedBg, alt, href, slot: "hero" });
        } else if (h >= 160 && absTop >= 1050) {
          seenSrcs.add(resolvedBg);
          classifiedBanners.push({ imageUrl: resolvedBg, alt, href, slot: "secondary" });
        }
      }

      const headerLogo = Array.from(
        document.querySelectorAll<HTMLImageElement>("header img, .header img, .header_logo img")
      )
        .map((img) => {
          const r = img.getBoundingClientRect();
          return { src: img.currentSrc || img.src, width: r.width, height: r.height };
        })
        .find((i) => i.src && i.width >= 40 && i.height >= 16 && i.width <= 420);

      // Tema Irroba: menu principal em nav#menu (fora do <header>)
      const irrobaNavLinks = Array.from(
        document.querySelectorAll<HTMLAnchorElement>("nav#menu ul.navbar-nav > li.li-category > a")
      )
        .filter((a) => !a.closest(".mobile-store-informations, .visible-xs"))
        .map((a) => ({
          label: (a.textContent || a.title || "").replace(/\s+/g, " ").trim(),
          href: a.href,
        }))
        .filter((item) => item.label.length >= 2 && item.label.length <= 34);

      // Visible header nav links directly from live DOM
      const headerNavLinks = Array.from(
        document.querySelectorAll<HTMLAnchorElement>(
          ".header_nav_link, .header [class*='nav_link'], header [class*='nav_link'], header nav a, .header nav a, .js-nav-list-link, .site-nav__link--main, header a[href], .header a[href]"
        )
      )
        .filter((a) => {
          // Sublista de dropdown/megamenu; o próprio link e o <li> dele (item pai "dropdown") não contam
          const ownItem = a.closest("li");
          let node = a.parentElement;
          while (node) {
            if (
              node !== ownItem &&
              node.matches(
                "[class*='mega']:not([class*='has-']), [class*='submenu']:not([class*='has-']), [class*='dropdown']:not([class*='has-']), .categoriesList--sub"
              )
            ) {
              return false;
            }
            node = node.parentElement;
          }
          // Menu aninhado sem classe (`ul ul`): item de submenu
          return !(ownItem && ownItem.parentElement?.closest("li"));
        })
        .map((a) => {
          // Sem o texto de svg/style embutidos no link (ícone de seta com <style>)
          const clone = a.cloneNode(true) as HTMLElement;
          clone.querySelectorAll("svg, style, script, noscript, template").forEach((n) => n.remove());
          return {
            label: (clone.textContent || "").replace(/\s+/g, " ").trim(),
            href: a.href,
          };
        })
        .filter((item) => item.label.length >= 2 && item.label.length <= 34);
      const liveNavLinks = irrobaNavLinks.length >= 3 ? irrobaNavLinks : headerNavLinks;

      // Estilo do 1º link visível do menu (cor, caixa e tamanho do texto)
      const navAnchors = Array.from(
        document.querySelectorAll<HTMLAnchorElement>(
          "nav#menu ul.navbar-nav > li.li-category > a, .header_nav_link, header nav a, .header nav a, .js-nav-list-link, .site-nav__link--main"
        )
      );
      const firstVisibleNav = navAnchors.find((a) => {
        const r = a.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (a.textContent || "").trim().length >= 2;
      });
      const navStyle = firstVisibleNav ? getComputedStyle(firstVisibleNav) : null;
      const navLinkFontSize = navStyle ? Number.parseFloat(navStyle.fontSize) : NaN;

      return {
        bodyBackground,
        bodyForeground: bodyStyle.color,
        surfaceBackground,
        benefitsBackground,
        announcementBackground: announcementBg,
        announcementForeground: announcementFg,
        announcementText,
        headerBackground: pickVisibleBg(headerEl),
        headerForeground: headerStyle?.color,
        headerIsOverlay,
        headerPosition: headerStyle?.position,
        footerBackground,
        footerForeground,
        primaryButtonBg,
        primaryButtonColor,
        secondaryButtonBg,
        secondaryButtonColor,
        borderRadiusPx,
        headingFont,
        bodyFont,
        classifiedBanners,
        headerLogoUrl: headerLogo?.src,
        logoWidthPx: headerLogo ? Math.round(headerLogo.width) : undefined,
        logoHeightPx: headerLogo ? Math.round(headerLogo.height) : undefined,
        navLinkForeground: navStyle?.color,
        navLinkTransform: navStyle?.textTransform,
        navLinkFontSizePx: Number.isFinite(navLinkFontSize) ? navLinkFontSize : undefined,
        liveNavLinks,
      };
    }));

    const parsed = extractStoreFromHtml(renderedHtml, normalizedUrl);
    if (fastPlatform !== "Desconhecida" && parsed.detectedPlatform === "Plataforma Não Identificada") {
      parsed.detectedPlatform = fastPlatform;
    }

    if (domInspection.headerLogoUrl) {
      parsed.logoUrl = domInspection.headerLogoUrl;
    }

    if (domInspection.liveNavLinks.length >= 3) {
      const seenNav = new Set<string>();
      const cleanNav: ExtractedStoreData["categories"] = [];
      for (const link of domInspection.liveNavLinks) {
        if (cleanNav.length >= 9) break;
        if (isUsefulNavLink(link.label, link.href) && !seenNav.has(link.label.toLowerCase())) {
          seenNav.add(link.label.toLowerCase());
          cleanNav.push({
            label: link.label,
            href: resolveAssetUrl(link.href, normalizedUrl) ?? "#",
          });
        }
      }
      if (cleanNav.length >= 3) {
        // Subcategorias vêm da leitura estática do HTML renderizado (submenus ocultos continuam no DOM)
        parsed.categories = mergeNavChildren(cleanNav, parsed.categories);
      }
    }

    if (domInspection.classifiedBanners.length > 0) {
      const mergedBanners: ExtractedBanner[] = domInspection.classifiedBanners.map((b) => ({
        imageUrl: b.imageUrl,
        alt: b.alt,
        href: resolveAssetUrl(b.href, normalizedUrl),
        slot: b.slot,
        label: b.label,
      }));
      const seenBannerUrls = new Set(mergedBanners.map((b) => b.imageUrl));
      for (const hb of parsed.banners) {
        if (!seenBannerUrls.has(hb.imageUrl)) {
          seenBannerUrls.add(hb.imageUrl);
          mergedBanners.push(hb);
        }
      }
      parsed.banners = mergedBanners;
    }

    if (domInspection.announcementText) {
      parsed.announcementText = domInspection.announcementText;
    }

    if (parsed.detectedPlatform === "Shopify" && parsed.products.length < 6) {
      const shopifyProducts = await tryShopifyProductsProbe(normalizedUrl);
      if (shopifyProducts.length > parsed.products.length) {
        parsed.products = shopifyProducts;
      }
    }

    parsed.screenshotPath = screenshotPublicPath;
    parsed.fullScreenshotPath = fullScreenshotPublicPath;
    const liveTokens: ExtractedTokensWithHeaderStyle = {
      bodyBackground: domInspection.bodyBackground,
      bodyForeground: domInspection.bodyForeground,
      surfaceBackground: domInspection.surfaceBackground,
      benefitsBackground: domInspection.benefitsBackground,
      announcementBackground: domInspection.announcementBackground,
      announcementForeground: domInspection.announcementForeground,
      headerBackground: domInspection.headerBackground,
      headerForeground: domInspection.headerForeground,
      headerIsOverlay: domInspection.headerIsOverlay,
      headerPosition: domInspection.headerPosition,
      footerBackground: domInspection.footerBackground,
      footerForeground: domInspection.footerForeground,
      primaryButtonBg: domInspection.primaryButtonBg,
      primaryButtonColor: domInspection.primaryButtonColor,
      secondaryButtonBg: domInspection.secondaryButtonBg,
      secondaryButtonColor: domInspection.secondaryButtonColor,
      accentColor: domInspection.primaryButtonBg,
      headingFont: domInspection.headingFont,
      bodyFont: domInspection.bodyFont,
      borderRadiusPx: domInspection.borderRadiusPx,
      navLinkForeground:
        domInspection.navLinkForeground ?? (parsed.tokens as ExtractedTokensWithHeaderStyle).navLinkForeground,
      navLinkTransform: domInspection.navLinkTransform,
      navLinkFontSizePx: domInspection.navLinkFontSizePx,
      logoWidthPx: domInspection.logoWidthPx,
      logoHeightPx: domInspection.logoHeightPx,
    };
    parsed.tokens = liveTokens;

    signal?.throwIfAborted();
    await enrichProductsByCategory(parsed, normalizedUrl);
    await Promise.allSettled(pendingCaptures);
    normalizeExtractedImageUrls(parsed, normalizedUrl);
    signal?.throwIfAborted();
    await mirrorCriticalImages(
      parsed,
      normalizedUrl,
      capturesDir,
      slug,
      page.request,
      (done, total) =>
        report({
          step: "images",
          message: `Copiando imagens da loja (${done}/${total})...`,
          fraction: 0.6 + 0.32 * (total ? done / total : 1),
        }),
      capturedImages
    );

    return parsed;
  } catch (error) {
    // Cancelado/estourou o orçamento: não roda o fallback inteiro (enrich + mirror) à toa
    if (fastHtml && !signal?.aborted) {
      const fallback = extractStoreFromHtml(fastHtml, normalizedUrl);
      fallback.detectedPlatform = fastPlatform;
      if (fallback.detectedPlatform === "Shopify" && fallback.products.length < 4) {
        const shopifyProducts = await tryShopifyProductsProbe(normalizedUrl);
        if (shopifyProducts.length > 0) fallback.products = shopifyProducts;
      }
      await enrichProductsByCategory(fallback, normalizedUrl);
      report({ step: "fallback", message: "Navegador falhou; usando leitura rápida do HTML...", fraction: 0.5 });
      if (error instanceof StoreBlockedError) {
        fallback.extractionWarnings = [buildBlockedWarning(error.reason, true)];
      }
      normalizeExtractedImageUrls(fallback, normalizedUrl);
      await mirrorCriticalImages(fallback, normalizedUrl, capturesDir, slug);
      return fallback;
    }
    // Loja bloqueou o HTTP e o navegador: segue sem dados, com o motivo claro (nunca para SSRF)
    const blockedReason =
      error instanceof StoreBlockedError ? error.reason : !(error instanceof UnsafeUrlError) ? fastBlockedReason : undefined;
    if (blockedReason && !signal?.aborted) {
      console.warn(`[extract] ${normalizedUrl} bloqueou a leitura: ${blockedReason}`);
      return buildBlockedStoreData(normalizedUrl, blockedReason);
    }
    throw error;
  } finally {
    if (context) {
      await context.close().catch(() => undefined);
    }
  }
}

function isInvalidImagePayload(buf: Buffer): boolean {
  const head = buf.subarray(0, 64).toString("utf8").trimStart().toLowerCase();
  return head.startsWith("<svg") || head.startsWith("<!doctype") || head.startsWith("<html");
}

function detectExtFromMagicBytes(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return ".png";
  }
  if (buf.length >= 4 && buf.subarray(0, 4).toString("ascii") === "GIF8") return ".gif";
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return ".webp";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(4, 8).toString("ascii") === "ftyp" &&
    (buf.subarray(8, 12).toString("ascii") === "avif" ||
      buf.subarray(8, 12).toString("ascii") === "avis")
  ) {
    return ".avif";
  }
  return null;
}

/** Retorna null para SVG: SVG pode carregar script e não é espelhado. */
function extFromContentType(ct: string, url: string, buf?: Buffer): string | null {
  const lower = ct.toLowerCase();
  if (lower.includes("svg")) return null;
  if (/\.svg$/i.test(url.split("?")[0] ?? "")) return null;
  if (buf && isInvalidImagePayload(buf)) return null;
  if (lower.includes("webp")) return ".webp";
  if (lower.includes("png")) return ".png";
  if (lower.includes("jpeg") || lower.includes("jpg")) return ".jpg";
  if (lower.includes("gif")) return ".gif";
  if (lower.includes("avif")) return ".avif";
  if ((!lower || lower.includes("octet-stream")) && buf) {
    const detected = detectExtFromMagicBytes(buf);
    if (detected) return detected;
  }
  const pathExt = path.extname(url.split("?")[0] ?? "").toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif"].includes(pathExt)) {
    return pathExt === ".jpeg" ? ".jpg" : pathExt;
  }
  if (buf) {
    const detected = detectExtFromMagicBytes(buf);
    if (detected) return detected;
  }
  return ".jpg";
}

/** Exportada para testes. */
export async function mirrorCriticalImages(
  store: ExtractedStoreData,
  refererUrl: string,
  capturesDir: string,
  slug: string,
  pwRequest?: APIRequestContext,
  onImageProgress?: (done: number, total: number) => void,
  capturedImages?: Map<string, { buf: Buffer; ct: string }>
): Promise<void> {
  const urlsToMirror = new Set<string>();
  const addUrl = (u?: string) => {
    if (u && (u.startsWith("http://") || u.startsWith("https://"))) {
      urlsToMirror.add(u);
    }
  };

  addUrl(store.logoUrl);
  for (const b of store.banners) addUrl(b.imageUrl);
  // Prioritize primary imageUrl of all products before categories & secondary gallery images
  for (const p of store.products.slice(0, 48)) addUrl(p.imageUrl);
  for (const c of store.categories.slice(0, 12)) addUrl(c.imageUrl);
  for (const p of store.products.slice(0, 28)) {
    if (p.images[1]) addUrl(p.images[1]);
  }

  const urlList = Array.from(urlsToMirror).slice(0, 90);
  const localMap = new Map<string, string>();
  const brokenUrls = new Set<string>();

  const downloadOne = async (rawUrl: string): Promise<void> => {
    // SSRF: valida antes de qualquer acesso (inclusive cache) e não remove do array se bloqueado
    if (!(await isPublicHttpUrl(rawUrl))) return;

    const hash = crypto.createHash("sha1").update(rawUrl).digest("hex").slice(0, 12);
    const tryDownload = async (candidateUrl: string): Promise<{ buf: Buffer; ct: string } | null> => {
      if (!(await isPublicHttpUrl(candidateUrl))) return null;
      try {
        if (pwRequest) {
          const res = await followPublicRedirects(
            candidateUrl,
            (u) =>
              pwRequest.get(u, {
                headers: {
                  Referer: refererUrl,
                  Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                },
                timeout: 7000,
                maxRedirects: 0,
              }),
            (r) => ({ status: r.status(), location: r.headers()["location"] })
          );
          if (!res) return null;
          if (!res.ok()) return null;
          const ct = res.headers()["content-type"] || "";
          if (ct && !ct.toLowerCase().includes("image") && !ct.toLowerCase().includes("octet-stream")) {
            return null;
          }
          // APIResponse não tem stream: corta pelo content-length declarado antes de ler o corpo
          if (Number(res.headers()["content-length"]) > MAX_MIRROR_IMAGE_BYTES) return null;
          const buf = await res.body();
          if (buf.length < 300 || buf.length > MAX_MIRROR_IMAGE_BYTES || isInvalidImagePayload(buf)) return null;
          return { buf, ct };
        }
      } catch {
        // fallback to native fetch below
      }
      try {
        const res = await fetchPublic(candidateUrl, {
          headers: {
            "User-Agent":
              BROWSER_USER_AGENT,
            Referer: refererUrl,
            Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
          },
          signal: AbortSignal.timeout(7000),
        });
        if (!res || !res.ok) return null;
        const ct = res.headers.get("content-type") || "";
        if (ct && !ct.toLowerCase().includes("image") && !ct.toLowerCase().includes("octet-stream")) {
          return null;
        }
        const buf = await readBufferCapped(res, MAX_MIRROR_IMAGE_BYTES);
        if (buf.length < 300 || isInvalidImagePayload(buf)) return null;
        return { buf, ct };
      } catch {
        return null;
      }
    };

    const cached = capturedImages?.get(rawUrl);
    let downloaded: { buf: Buffer; ct: string } | null =
      cached && cached.buf.length >= 300 && !isInvalidImagePayload(cached.buf) ? cached : null;

    if (!downloaded) {
      downloaded = await tryDownload(rawUrl);
      // If upgraded -1024-1024 Nuvemshop URL returned 404, gracefully retry -640-0 / -480-0
      if (!downloaded && /-1024-1024\.(webp|jpg|jpeg|png)(\?.*)?$/i.test(rawUrl)) {
        downloaded =
          (await tryDownload(rawUrl.replace(/-1024-1024\./i, "-640-0."))) ??
          (await tryDownload(rawUrl.replace(/-1024-1024\./i, "-480-0.")));
      }
      // Idem para a foto ampliada da Loja Integrada: volta ao tamanho da vitrine
      const awsliSize = `/${AWSLI_PRODUCT_SIZE}/`;
      if (!downloaded && rawUrl.startsWith("https://cdn.awsli.com.br/") && rawUrl.includes(awsliSize)) {
        downloaded = await tryDownload(rawUrl.replace(awsliSize, "/300x300/"));
      }
    }

    if (!downloaded) {
      brokenUrls.add(rawUrl);
      return;
    }
    const ext = extFromContentType(downloaded.ct, rawUrl, downloaded.buf);
    if (!ext) {
      brokenUrls.add(rawUrl);
      return;
    }
    const filename = `${mirrorFilePrefix(slug)}${hash}${ext}`;
    const diskPath = path.join(capturesDir, filename);
    await fs.writeFile(diskPath, downloaded.buf);
    localMap.set(rawUrl, `/api/captures/${filename}`);
  };

  // Controlled concurrency of 8 downloads at a time
  const BATCH = 8;
  for (let i = 0; i < urlList.length; i += BATCH) {
    await Promise.allSettled(urlList.slice(i, i + BATCH).map((u) => downloadOne(u)));
    onImageProgress?.(Math.min(i + BATCH, urlList.length), urlList.length);
  }

  const remap = (u?: string): string | undefined => (u ? localMap.get(u) ?? u : u);

  store.logoUrl = remap(store.logoUrl);
  const mappedBanners = store.banners.map((b) => ({
    ...b,
    imageUrl: localMap.get(b.imageUrl) ?? b.imageUrl,
  }));
  const healthyBanners = mappedBanners.filter((b) => !brokenUrls.has(b.imageUrl));
  store.banners = healthyBanners.length > 0 ? healthyBanners : mappedBanners;
  store.categories = store.categories.map((c) => ({
    ...c,
    imageUrl: remap(c.imageUrl),
  }));
  store.products = store.products.map((p) => ({
    ...p,
    imageUrl: localMap.get(p.imageUrl) ?? p.imageUrl,
    images: p.images.map((img) => localMap.get(img) ?? img),
  }));
}

async function enrichProductsByCategory(
  store: ExtractedStoreData,
  baseUrl: string
): Promise<void> {
  let baseHost = "";
  try {
    baseHost = new URL(baseUrl).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return;
  }

  const candidateCategories = store.categories
    .filter((cat) => {
      if (!cat.href || cat.href === "#") return false;
      try {
        const u = new URL(cat.href);
        return u.hostname.replace(/^www\./, "").toLowerCase() === baseHost && u.pathname !== "/";
      } catch {
        return false;
      }
    })
    .slice(0, 8);

  if (candidateCategories.length === 0) return;

  const byTitle = new Map<string, ExtractedProduct>();
  for (const prod of store.products) {
    byTitle.set(prod.title.toLowerCase(), prod);
  }

  const results = await Promise.allSettled(
    candidateCategories.map(async (cat) => {
      const res = await fetchPublic(cat.href, {
        headers: {
          "User-Agent":
            BROWSER_USER_AGENT,
          Accept: "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!res) throw new Error("URL interna bloqueada");
      if (!res.ok) {
        await res.body?.cancel().catch(() => undefined);
        return { cat, products: [] as ExtractedProduct[] };
      }
      const html = await readTextCapped(res);
      const catData = extractStoreFromHtml(html, cat.href);
      return { cat, products: catData.products.slice(0, 8) };
    })
  );

  for (const [catIdx, result] of results.entries()) {
    if (result.status !== "fulfilled") continue;
    const { cat, products } = result.value;

    for (const [pIdx, prod] of products.entries()) {
      const key = prod.title.toLowerCase();
      const existing = byTitle.get(key);
      if (existing) {
        if (!existing.categories.includes(cat.label)) {
          existing.categories.push(cat.label);
        }
        if (existing.category === "Destaques" || existing.category === store.categories[0]?.label) {
          existing.category = cat.label;
        }
      } else if (store.products.length < 48) {
        const enriched: ExtractedProduct = {
          ...prod,
          id: `prod-cat-${catIdx + 1}-${pIdx + 1}`,
          category: cat.label,
          categories: [cat.label],
        };
        byTitle.set(key, enriched);
        store.products.push(enriched);
      }
    }
  }
}
