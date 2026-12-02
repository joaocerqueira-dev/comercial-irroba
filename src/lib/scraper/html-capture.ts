/**
 * Captura de um documento HTML montado aqui (prévia de abertura), em 1440 e 390, página inteira.
 * JavaScript desligado e rede interna bloqueada: o HTML veio da IA. Chamar dentro de `withBrowserSlot`.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { BROWSER_USER_AGENT } from "@/lib/net/constants";
import { CAPTURES_DIR } from "@/lib/files/captures";
import { getSharedBrowser } from "./browser";
import { installSsrfGuard } from "./page-guard";

const MOBILE_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const VIEWS = [
  { nome: "1440", width: 1440, height: 900, mobile: false },
  { nome: "390", width: 390, height: 844, mobile: true },
] as const;
export type CaptureView = (typeof VIEWS)[number]["nome"];
/** Imagens e fontes que não chegam nisto ficam de fora da captura. */
const LOAD_TIMEOUT_MS = 15_000;

/**
 * `file` é o nome-base, sem extensão (ex.: `up-<id>-ab-<hash>-A`); grava `<file>-1440.jpg`
 * e `<file>-390.jpg` e devolve os caminhos públicos, na ordem computador e celular.
 * `views` restringe as larguras (ex.: só "1440" para as propostas anteriores da conferência).
 */
export async function captureHtml(
  html: string,
  file: string,
  { signal, capturesDir = CAPTURES_DIR, views }: { signal?: AbortSignal; capturesDir?: string; views?: ReadonlyArray<CaptureView> } = {},
): Promise<string[]> {
  signal?.throwIfAborted();
  const base = path.basename(file);
  await fs.mkdir(capturesDir, { recursive: true });
  const browser = await getSharedBrowser();
  const out: string[] = [];
  for (const v of VIEWS.filter((x) => !views || views.includes(x.nome))) {
    signal?.throwIfAborted();
    const context = await browser.newContext({
      viewport: { width: v.width, height: v.height },
      isMobile: v.mobile,
      hasTouch: v.mobile,
      locale: "pt-BR",
      javaScriptEnabled: false,
      serviceWorkers: "block",
      userAgent: v.mobile ? MOBILE_UA : BROWSER_USER_AGENT,
    });
    const onAbort = () => void context.close().catch(() => undefined);
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const page = await context.newPage();
      await installSsrfGuard(page);
      // Imagem lenta não derruba a captura: o que carregou até o limite entra
      await page.setContent(html, { waitUntil: "load", timeout: LOAD_TIMEOUT_MS }).catch((err: unknown) => {
        if (!(err instanceof Error && err.name === "TimeoutError")) throw err;
      });
      const name = `${base}-${v.nome}.jpg`;
      await page.screenshot({ path: path.join(capturesDir, name), type: "jpeg", quality: 72, fullPage: true, timeout: 20_000 });
      out.push(`/api/captures/${name}`);
    } finally {
      signal?.removeEventListener("abort", onAbort);
      await context.close().catch(() => undefined);
    }
  }
  return out;
}
