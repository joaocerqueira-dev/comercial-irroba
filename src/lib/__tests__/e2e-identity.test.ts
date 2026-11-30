import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { chromium } from "playwright";
import { chromiumLaunchOptions, getSharedBrowser } from "@/lib/scraper/browser";

// Mesma técnica de playwright-redirect.test.ts: só http://localhost:<porta> passa por "público".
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

import { captureStoreIdentity } from "@/lib/scraper/identity-extractor";

let canLaunch = true;
try {
  const b = await chromium.launch(chromiumLaunchOptions());
  await b.close();
} catch {
  canLaunch = false;
}

const hits: string[] = [];
let server: http.Server;
const html = (body: string) => `<!doctype html><meta charset="utf-8"><title>Loja</title><body style="margin:0;background:rgb(250,250,250)">${body}`;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    const pages: Record<string, string> = {
      "/": html(`<div class="topbar">Frete grátis acima de R$ 299</div>
        <header style="background:rgb(17,34,51)"><a href="/botas">Botas de couro</a><a href="/sobre">Sobre nós</a></header>
        <h1 style="font-family:Archivo,sans-serif">A bota que aguenta barro e balada</h1>
        <button style="background:rgb(200,10,20);color:#fff" onclick="fetch('/clicou')">Comprar</button>
        <a href="/carrinho">Carrinho</a>`),
      "/sobre": html("<p>Começamos na garagem do vô Zé em 1987.</p>"),
      "/p1": html("<p>Frete grátis acima de R$ 399 para o Sul</p>"),
    };
    if (req.url === "/botas") {
      res.writeHead(302, { location: `http://127.0.0.1:${(server.address() as AddressInfo).port}/interno` });
      return res.end();
    }
    const body = pages[req.url ?? ""];
    res.writeHead(body ? 200 : 404, { "content-type": "text/html" });
    res.end(body ?? "nada");
  });
  await new Promise<void>((r) => server.listen(0, r));
  allow.origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  if (canLaunch) await (await getSharedBrowser()).close().catch(() => undefined);
  server.close();
});

describe.skipIf(!canLaunch)("captura da identidade num Chromium real", () => {
  it("mede a loja, lê páginas internas, acusa promessa divergente, não clica e não segue para a rede interna", async () => {
    const id = await captureStoreIdentity(`${allow.origin}/`, { hints: { categorias: ["/botas"], produtos: ["/p1"] } });
    expect(id.paleta.fundos).toEqual(expect.arrayContaining(["#FAFAFA", "#112233"]));
    expect(id.paleta.botoes).toContain("#C80A14");
    expect(id.fontes).toContain("Archivo");
    expect(id.menu).toContain("Botas de couro");
    expect(id.frasesCandidatas).toContainEqual({ frase: "Começamos na garagem do vô Zé em 1987.", fonte: `${allow.origin}/sobre` });
    expect(id.promessas.find((p) => p.tipo === "frete")).toMatchObject({ situacao: "conflito" });
    expect(id.paginas.find((p) => p.tipo === "categoria")?.erro).toBeTruthy();
    expect(hits).not.toContain("/interno");
    expect(hits).not.toContain("/clicou");
    expect(hits).not.toContain("/carrinho");
  }, 90_000);

  it("home que não abre derruba a captura; cancelar interrompe", async () => {
    await expect(captureStoreIdentity(`${allow.origin}/404`, { hints: { categorias: [], produtos: [] } })).rejects.toThrow();
    const c = new AbortController();
    const job = captureStoreIdentity(`${allow.origin}/`, { hints: { categorias: [], produtos: [] }, signal: c.signal });
    setTimeout(() => c.abort(), 600);
    await expect(job).rejects.toThrow();
  }, 60_000);
});
