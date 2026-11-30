/** Captura de referência (port de skill-lime/scripts/capturas.mjs): página inteira em 1440 e 390, só leitura. */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Page } from "playwright";
import { BROWSER_USER_AGENT } from "@/lib/net/constants";
import { CAPTURES_DIR, uploadFilePrefix } from "@/lib/files/captures";
import { getSharedBrowser } from "./browser";
import { gotoPublic, installSsrfGuard, withPageTimeout } from "./page-guard";

const MAX_HEIGHT = 9000;
const MOBILE_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const VIEWS = [
  { nome: "1440", width: 1440, height: 900, mobile: false },
  { nome: "390", width: 390, height: 844, mobile: true },
] as const;

export interface ReferenceCapture {
  url: string;
  titulo: string;
  /** Caminhos públicos: [computador, celular]. */
  capturas: string[];
  /** Seções na ordem da página, para quem não lê imagem. */
  estrutura: Array<{ titulo: string; altura: number; imagens: number }>;
}

/** Esconde (sem clicar) pop-ups, avisos de cookie e camadas fixas. Roda dentro da página. */
function hideOverlays() {
  const kw = /cookie|consent|lgpd|privac|modal|popup|pop-up|newsletter|notif|onesignal|cep|geoloc|overlay|lightbox|chat|whats/i;
  const hide = (e: Element) => (e as HTMLElement).style.setProperty("display", "none", "important");
  document.querySelectorAll("dialog[open], [role=dialog], [aria-modal=true]").forEach(hide);
  for (const e of [...document.querySelectorAll("body *")].slice(0, 8000)) {
    const s = getComputedStyle(e);
    const z = Number(s.zIndex) || 0;
    if (s.position !== "fixed" && s.position !== "sticky" && !(s.position === "absolute" && z >= 1000)) continue;
    const r = e.getBoundingClientRect();
    const word = kw.test(`${e.id} ${e.getAttribute("class") ?? ""} ${e.getAttribute("role") ?? ""} ${e.getAttribute("aria-label") ?? ""}`);
    if (r.top <= 2 && r.height < innerHeight * 0.2 && !word) continue; // cabeçalho
    if (r.width * r.height > innerWidth * innerHeight * 0.12 || word || (z > 999 && r.top > innerHeight * 0.5)) hide(e);
  }
  document.documentElement.style.overflow = document.body.style.overflow = "auto";
}

function readStructure() {
  return [...document.querySelectorAll("main > *, #content > *, body > section, main section, [class*=section], [class*=module]")]
    .map((e) => ({ e, r: e.getBoundingClientRect() }))
    .filter(({ r }) => r.height > 120 && r.width > 300)
    .slice(0, 40)
    .map(({ e, r }) => ({
      titulo: ((e.querySelector("h1,h2,h3,[class*=title]") as HTMLElement | null)?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80),
      altura: Math.round(r.height),
      imagens: e.querySelectorAll("img, video, picture").length,
    }));
}

async function shoot(page: Page, url: string, file: string) {
  await installSsrfGuard(page);
  const res = await gotoPublic(page, url, { waitUntil: "domcontentloaded", timeout: 20_000 });
  if (!res || res.status() >= 400) throw new Error(`o site respondeu ${res?.status() ?? "nada"}`);
  await page.waitForTimeout(2000);
  await withPageTimeout(page.evaluate(hideOverlays));
  await withPageTimeout(
    page.evaluate(async (max) => {
      for (let y = 0; y < Math.min(document.documentElement.scrollHeight, max); y += 700) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 160));
      }
      window.scrollTo(0, 0);
    }, MAX_HEIGHT),
  );
  await page.waitForTimeout(500);
  await withPageTimeout(page.evaluate(hideOverlays));
  const info = await withPageTimeout(
    page.evaluate(() => ({ text: document.body.innerText.trim().length, h: document.documentElement.scrollHeight, title: document.title.slice(0, 200) })),
  );
  // Tela de bloqueio ou página em branco não serve de referência
  if (info.text < 200 || /access denied|attention required|just a moment|captcha|forbidden/i.test(info.title)) {
    throw new Error("a página veio em branco ou bloqueada");
  }
  const size = page.viewportSize()!;
  await page.screenshot({
    path: file,
    type: "jpeg",
    quality: 72,
    fullPage: true,
    clip: { x: 0, y: 0, width: size.width, height: Math.min(info.h, MAX_HEIGHT) },
    timeout: 20_000,
  });
  return { titulo: info.title, estrutura: await withPageTimeout(page.evaluate(readStructure)), url: page.url() };
}

/** Lança erro com motivo legível se a página não abrir ou vier bloqueada. */
export async function captureReference(
  url: string,
  previewId: string,
  { signal, capturesDir = CAPTURES_DIR }: { signal?: AbortSignal; capturesDir?: string } = {},
): Promise<ReferenceCapture> {
  signal?.throwIfAborted();
  await fs.mkdir(capturesDir, { recursive: true });
  const browser = await getSharedBrowser();
  // Prefixo de upload: exclusão do preview e captures:gc já tratam estes arquivos como dele
  const base = `${uploadFilePrefix(previewId)}ref-${crypto.createHash("sha256").update(url).digest("hex").slice(0, 10)}`;
  const out: ReferenceCapture = { url, titulo: "", capturas: [], estrutura: [] };
  for (const v of VIEWS) {
    signal?.throwIfAborted();
    const context = await browser.newContext({
      viewport: { width: v.width, height: v.height },
      isMobile: v.mobile,
      hasTouch: v.mobile,
      locale: "pt-BR",
      serviceWorkers: "block",
      userAgent: v.mobile ? MOBILE_UA : BROWSER_USER_AGENT,
    });
    const onAbort = () => void context.close().catch(() => undefined);
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const file = `${base}-${v.nome}.jpg`;
      const shot = await shoot(await context.newPage(), url, path.join(capturesDir, file));
      out.capturas.push(`/api/captures/${file}`);
      if (!v.mobile) Object.assign(out, shot);
    } catch (err) {
      signal?.throwIfAborted();
      // Sem o computador não há o que ler; só o celular falhar não derruba a referência
      if (!v.mobile) throw err;
    } finally {
      signal?.removeEventListener("abort", onAbort);
      await context.close().catch(() => undefined);
    }
  }
  return out;
}
