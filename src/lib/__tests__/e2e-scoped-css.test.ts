import { describe, expect, it, vi } from "vitest";
import { chromium } from "playwright";
import { NextRequest } from "next/server";
import { chromiumLaunchOptions } from "@/lib/scraper/browser";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { makeSampleExtracted } from "./fixtures";

const repo = vi.hoisted(() => ({ getPreviewWithBlueprint: vi.fn() }));
vi.mock("@/lib/previews/repository", () => repo);

import { GET as renderGET } from "@/app/render/[slug]/route";

let canLaunch = true;
try {
  const b = await chromium.launch(chromiumLaunchOptions());
  await b.close();
} catch {
  canLaunch = false;
}

const BLOCK = `<style>
.gf-a{position:relative;color:rgb(1,2,3);animation:gf-in 30s linear infinite alternate}
.gf-a .x{color:rgb(4,5,6)}
.gf-cover{position:absolute;inset:0;z-index:99999}
@keyframes gf-in{from{opacity:0}to{opacity:1}}
@media (max-width:600px){.gf-a{color:rgb(7,8,9)}}
body{background:rgb(255,0,255)!important}
.footer-x,footer{display:none!important}
</style><div class="gf-a" id="alvo">Bloco <b class="x">real</b></div>`;

describe.skipIf(!canLaunch)("<style> do bloco HTML num Chromium real", () => {
  it("estiliza o bloco, não vaza para a página e ?print=1 congela no quadro final", async () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.sections.customSections = [{ id: "custom-html-1", kind: "html", title: "T", width: "full", html: BLOCK }];
    repo.getPreviewWithBlueprint.mockResolvedValue({
      status: "ok",
      preview: { id: "p", slug: "x", ownerId: null, updatedAt: new Date(5), legacyPublic: true, shareExpiresAt: null, sharePasswordHash: null },
      blueprint: bp,
    });
    const load = async (q: string) => {
      const res = await renderGET(new NextRequest(`http://app.test/render/x${q}`), { params: Promise.resolve({ slug: "x" }) });
      expect(res.status).toBe(200);
      return { html: await res.text(), etag: res.headers.get("etag"), csp: res.headers.get("content-security-policy")! };
    };
    const normal = await load("");
    const print = await load("?print=1");
    expect(print.etag).not.toBe(normal.etag);

    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      const open = async (doc: typeof normal, width: number) => {
        const page = await browser.newPage({ viewport: { width, height: 900 } });
        await page.route("**/*", (r) =>
          r.request().url() === "http://app.test/render/x"
            ? r.fulfill({ contentType: "text/html", body: doc.html, headers: { "Content-Security-Policy": doc.csp } })
            : r.abort(),
        );
        await page.goto("http://app.test/render/x", { waitUntil: "domcontentloaded" });
        return page;
      };
      const read = (page: Awaited<ReturnType<typeof open>>) =>
        page.evaluate(() => {
          const s = (q: string) => getComputedStyle(document.querySelector(q)!);
          return {
            a: s("#alvo").color, x: s("#alvo .x").color, body: s("body").backgroundColor,
            footer: s("footer").display, opacity: Number(s("#alvo").opacity),
          };
        });

      const desk = await read(await open(normal, 1440));
      expect(desk).toMatchObject({ a: "rgb(1, 2, 3)", x: "rgb(4, 5, 6)" });
      expect(desk.body).not.toBe("rgb(255, 0, 255)");
      expect(desk.footer).not.toBe("none");
      expect(desk.opacity).toBeLessThan(0.5);

      expect((await read(await open(normal, 390))).a).toBe("rgb(7, 8, 9)");

      const printPage = await open(print, 1440);
      await printPage.waitForTimeout(100);
      expect((await read(printPage)).opacity).toBe(1);
    } finally {
      await browser.close();
    }
  }, 60_000);
});
