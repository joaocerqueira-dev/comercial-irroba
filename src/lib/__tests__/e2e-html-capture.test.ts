import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { chromium } from "playwright";
import { chromiumLaunchOptions, getSharedBrowser } from "@/lib/scraper/browser";

// Mesma técnica de e2e-identity.test.ts: só http://localhost:<porta> passa por "público".
const allow = vi.hoisted(() => ({ origin: "" }));
vi.mock("@/lib/net/safe-url", async (orig) => {
  const real = await orig<typeof import("@/lib/net/safe-url")>();
  const isFake = (raw: string) => Boolean(allow.origin) && URL.canParse(raw) && new URL(raw).origin === allow.origin;
  return {
    ...real,
    assertPublicHttpUrl: async (raw: string) => (isFake(raw) ? new URL(raw) : real.assertPublicHttpUrl(raw)),
    isPublicHttpUrl: async (raw: string) => (isFake(raw) ? true : real.isPublicHttpUrl(raw)),
  };
});

import { captureHtml } from "@/lib/scraper/html-capture";

let canLaunch = true;
try {
  const b = await chromium.launch(chromiumLaunchOptions());
  await b.close();
} catch {
  canLaunch = false;
}

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const hits: string[] = [];
let server: http.Server;
let port = 0;
let dir = "";

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    res.writeHead(200, { "Content-Type": "image/png" });
    res.end(PNG);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
  allow.origin = `http://localhost:${port}`;
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "abertura-"));
});

afterAll(async () => {
  if (canLaunch) await (await getSharedBrowser()).close().catch(() => undefined);
  server.close();
  await fs.rm(dir, { recursive: true, force: true });
});

describe.skipIf(!canLaunch)("captureHtml num Chromium real", () => {
  it("fotografa em 1440 e 390 sem rodar script e sem chegar na rede interna", async () => {
    const html = `<!doctype html><body style="margin:0"><h1>Abertura</h1>
      <img src="http://localhost:${port}/loja.png" width="40" height="40">
      <img src="http://127.0.0.1:${port}/interno.png" width="40" height="40">
      <script>fetch("http://localhost:${port}/rodou-script")</script>
      <div style="height:1600px"></div></body>`;
    const out = await captureHtml(html, "up-p1-ab-x-A", { capturesDir: dir });
    expect(out).toEqual(["/api/captures/up-p1-ab-x-A-1440.jpg", "/api/captures/up-p1-ab-x-A-390.jpg"]);
    const jpg = await fs.readFile(path.join(dir, "up-p1-ab-x-A-1440.jpg"));
    expect(jpg.subarray(0, 2).toString("hex")).toBe("ffd8");
    expect(hits).toContain("/loja.png");
    expect(hits).not.toContain("/interno.png");
    expect(hits).not.toContain("/rodou-script");
  }, 60_000);

  it("views: as propostas anteriores saem só em 1440", async () => {
    const out = await captureHtml("<!doctype html><body><h1>Anterior</h1></body>", "up-p1-cf-x-H1", { capturesDir: dir, views: ["1440"] });
    expect(out).toEqual(["/api/captures/up-p1-cf-x-H1-1440.jpg"]);
    await expect(fs.access(path.join(dir, "up-p1-cf-x-H1-390.jpg"))).rejects.toThrow();
  }, 60_000);
});
