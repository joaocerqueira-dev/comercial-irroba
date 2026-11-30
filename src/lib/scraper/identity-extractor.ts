/**
 * Captura da identidade (port de skill-lime/scripts/extrair_origem.js): abre home, uma categoria,
 * até dois produtos e páginas institucionais, só lendo. Não clica em nada.
 */
import type { BrowserContext, Page } from "playwright";
import sharp from "sharp";
import { fetchPublic, readBufferCapped } from "@/lib/net/safe-fetch";
import { UnsafeUrlError } from "@/lib/net/safe-url";
import { buildIdentity, type PageKind, type RawPage } from "@/lib/proposal/identity";
import type { Identity } from "@/lib/proposal/schemas";
import { getSharedBrowser } from "./browser";
import { gotoPublic, installSsrfGuard, withPageTimeout } from "./page-guard";
import { BROWSER_USER_AGENT } from "@/lib/net/constants";

const MAX_INSTITUTIONAL = 3;
const MAX_PRODUCTS = 2;
const PHOTO_MAX_BYTES = 4_000_000;

const INSTITUTIONAL = /sobre|quem somos|nossa hist|trocas?\b|devolu|entrega|frete|faq|d[uú]vidas|guia de|medidas|pol[ií]tica de (?:troca|entrega|frete)/i;
// Páginas que não são conteúdo de loja (login, carrinho, busca, arquivos, filtros)
const SKIP_PATH = /\/(login|conta|account|cart|carrinho|checkout|busca|search|wishlist|favoritos|admin)\b|\.(pdf|jpe?g|png|webp|zip)$/i;

const host = (u: string) => new URL(u).hostname.replace(/^www\./, "").toLowerCase();

/** Endereço absoluto da mesma loja, sem âncora; null se for outro site ou página sem conteúdo. */
export function sameStoreUrl(raw: string | undefined, base: string): string | null {
  if (!raw || /^\s*(#|javascript:|mailto:|tel:|data:)/i.test(raw)) return null;
  try {
    const u = new URL(raw, base);
    if (!/^https?:$/.test(u.protocol) || host(u.href) !== host(base) || u.username || SKIP_PATH.test(u.pathname)) return null;
    u.hash = "";
    return u.pathname === "/" ? null : u.href;
  } catch {
    return null;
  }
}

export interface PageHints {
  categorias: Array<string | undefined>;
  produtos: Array<string | undefined>;
}

/** Que páginas abrir além da home. */
export function pickPages(home: Pick<RawPage, "url" | "links">, hints: PageHints): Array<{ tipo: PageKind; url: string }> {
  const used = new Set<string>([home.url.split("#")[0]]);
  const take = (list: Array<string | undefined>, n: number, tipo: PageKind) => {
    const out: Array<{ tipo: PageKind; url: string }> = [];
    for (const raw of list) {
      const url = sameStoreUrl(raw, home.url);
      if (!url || used.has(url) || out.length >= n) continue;
      used.add(url);
      out.push({ tipo, url });
    }
    return out;
  };
  const inst = home.links.filter((l) => INSTITUTIONAL.test(l.t)).map((l) => l.h);
  return [
    ...take(inst, MAX_INSTITUTIONAL, "institucional"),
    ...take(hints.categorias, 1, "categoria"),
    ...take(hints.produtos, MAX_PRODUCTS, "produto"),
  ];
}

/** Roda dentro da página: precisa ser autossuficiente. */
function measure(): Omit<RawPage, "tipo"> {
  const cs = (e: Element) => getComputedStyle(e);
  const hex = (c: string) => {
    const m = (c || "").match(/\d+(\.\d+)?/g);
    if (!/^rgb/.test(c) || !m || m.length < 3 || (m.length > 3 && +m[3] < 0.5)) return "";
    return "#" + m.slice(0, 3).map((x) => Math.round(+x).toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  const vis = (e: Element) => {
    const r = e.getBoundingClientRect();
    const s = cs(e);
    return r.width > 2 && r.height > 2 && s.visibility !== "hidden" && s.display !== "none";
  };
  const first = (sel: string) => [...document.querySelectorAll(sel)].find(vis);
  const text = (e: Element | undefined | null) => ((e as HTMLElement | null | undefined)?.innerText || "").trim();

  const area: Record<string, number> = {};
  const colors: Record<string, number> = {};
  const fonts: Record<string, number> = {};
  for (const e of [...document.querySelectorAll("body, body *")].slice(0, 6000)) {
    if (!vis(e)) continue;
    const s = cs(e);
    const r = e.getBoundingClientRect();
    const bg = hex(s.backgroundColor);
    if (bg) area[bg] = (area[bg] || 0) + Math.min(r.width * r.height, 2e6);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent || "").trim())) {
      const c = hex(s.color);
      if (c) colors[c] = (colors[c] || 0) + 1;
      const f = s.fontFamily.split(",")[0].replace(/["']/g, "").trim().slice(0, 60);
      if (f) fonts[f] = (fonts[f] || 0) + 1;
    }
  }
  const rank = (o: Record<string, number>, n: number) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);

  const header = first("header, #header, .header");
  const logoEl = header && [...header.querySelectorAll("img")].find(vis);
  const buttons = [...document.querySelectorAll("button, a.btn, .btn, [class*=button], [class*=comprar], input[type=submit]")]
    .filter(vis)
    .slice(0, 40)
    .map((e) => ({ bg: hex(cs(e).backgroundColor), color: hex(cs(e).color) }))
    .filter((b) => b.bg && b.color);
  const links = [...document.querySelectorAll("a[href]")]
    .slice(0, 800)
    .map((a) => ({ t: text(a).replace(/\s+/g, " ").slice(0, 60), h: (a as HTMLAnchorElement).href }))
    .filter((l) => l.t);
  return {
    url: location.href.split("#")[0],
    titulo: document.title.slice(0, 200),
    fundos: rank(area, 12),
    textos: rank(colors, 10),
    fontes: rank(fonts, 8),
    botoes: buttons,
    logo: (logoEl && ((logoEl as HTMLImageElement).currentSrc || (logoEl as HTMLImageElement).src)) || "",
    menu: header ? [...header.querySelectorAll("a")].filter(vis).map((a) => text(a).slice(0, 60)).filter(Boolean).slice(0, 40) : [],
    redes: [...document.querySelectorAll("a[href]")]
      .map((a) => (a as HTMLAnchorElement).href)
      .filter((h) => /instagram\.com|facebook\.com|tiktok\.com|youtube\.com|pinterest\./i.test(h))
      .slice(0, 20),
    tarja: text(first("[class*=topbar], [class*=top-bar], [class*=tarja], [class*=overline], [class*=announcement], [class*=aviso]")).slice(0, 600),
    linhas: text(document.body).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 700).map((l) => l.slice(0, 1200)),
    imagens: [...document.images]
      .filter((i) => vis(i) && i.naturalWidth >= 300)
      .slice(0, 60)
      .map((i) => ({ src: i.currentSrc || i.src, alt: i.alt || "", w: i.naturalWidth, h: i.naturalHeight })),
    links,
  };
}

/** Uma aba por página: navegação bloqueada ou quebrada não contamina a seguinte. */
async function readPage(context: BrowserContext, tipo: PageKind, url: string): Promise<RawPage> {
  const page = await context.newPage();
  try {
    return await readOpenPage(page, tipo, url);
  } finally {
    await page.close().catch(() => undefined);
  }
}

async function readOpenPage(page: Page, tipo: PageKind, url: string): Promise<RawPage> {
  await installSsrfGuard(page);
  const res = await gotoPublic(page, url, { waitUntil: "domcontentloaded", timeout: 22_000 });
  if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()}`);
  await page.waitForTimeout(1500);
  await withPageTimeout(
    page.evaluate(async () => {
      for (const p of [0.3, 0.6, 1, 0]) {
        window.scrollTo(0, Math.min(document.documentElement.scrollHeight, 9000) * p);
        await new Promise((r) => setTimeout(r, 450));
      }
    }),
  );
  return { tipo, ...(await withPageTimeout(page.evaluate(measure))) };
}

/** Baixa uma foto da loja já reduzida (para medir cor e mostrar à IA). Null se não der. */
export async function fetchPhoto(url: string, width = 640, signal?: AbortSignal): Promise<Buffer | null> {
  try {
    const timeout = AbortSignal.timeout(10_000);
    const res = await fetchPublic(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (!res?.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
    const buf = await readBufferCapped(res, PHOTO_MAX_BYTES);
    return await sharp(buf, { limitInputPixels: 40_000_000 })
      .resize({ width, withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 78 })
      .toBuffer();
  } catch {
    return null;
  }
}

/** Cor dominante das 3 maiores artes largas da home (banners de campanha). */
async function measureArt(home: RawPage, signal?: AbortSignal): Promise<Identity["paleta"]["artes"]> {
  const banners = home.imagens.filter((i) => i.w >= 900 && i.w / i.h >= 1.6).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 3);
  const out: Identity["paleta"]["artes"] = [];
  for (const b of banners) {
    const buf = await fetchPhoto(b.src, 320, signal);
    if (!buf) continue;
    const { dominant: d } = await sharp(buf).stats();
    out.push({ hex: `#${[d.r, d.g, d.b].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase()}`, fonte: b.src });
  }
  return out;
}

export interface IdentityCaptureOptions {
  hints: PageHints;
  signal?: AbortSignal;
  onProgress?: (message: string, fraction: number) => void;
}

/** Home obrigatória; página interna que falhar fica registrada e a captura continua. */
export async function captureStoreIdentity(sourceUrl: string, opts: IdentityCaptureOptions): Promise<Identity> {
  const { hints, signal, onProgress } = opts;
  signal?.throwIfAborted();
  const browser = await getSharedBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "pt-BR",
    serviceWorkers: "block",
    userAgent: BROWSER_USER_AGENT,
  });
  const onAbort = () => void context.close().catch(() => undefined);
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    onProgress?.("Abrindo a home da loja...", 0.05);
    const home = await readPage(context, "home", sourceUrl);
    const pages: RawPage[] = [home];
    const paginas: Identity["paginas"] = [{ tipo: "home", url: home.url, titulo: home.titulo }];
    const rest = pickPages(home, hints);
    for (const [i, target] of rest.entries()) {
      signal?.throwIfAborted();
      onProgress?.(`Lendo ${target.tipo} (${i + 1} de ${rest.length})...`, 0.2 + (0.65 * i) / rest.length);
      try {
        const read = await readPage(context, target.tipo, target.url);
        // Redirect para fora da loja não conta como página dela
        if (host(read.url) !== host(home.url)) throw new Error("redirecionou para outro site");
        pages.push(read);
        paginas.push({ tipo: target.tipo, url: read.url, titulo: read.titulo });
      } catch (err) {
        signal?.throwIfAborted();
        if (err instanceof UnsafeUrlError) console.warn(`[identidade] endereço bloqueado: ${target.url}`);
        paginas.push({ tipo: target.tipo, url: target.url, erro: "não abriu" });
      }
    }
    onProgress?.("Medindo as cores das artes...", 0.9);
    return buildIdentity(pages, paginas, await measureArt(home, signal));
  } finally {
    signal?.removeEventListener("abort", onAbort);
    await context.close().catch(() => undefined);
  }
}
