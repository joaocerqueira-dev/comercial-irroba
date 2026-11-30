import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { makeSampleExtracted, TEST_USERS, withSession } from "./fixtures";
import { buildIdentity, type RawPage } from "@/lib/proposal/identity";

let stored: Record<string, unknown> | null = null;
const db = vi.hoisted(() => ({
  storePreview: { findUnique: vi.fn() },
  proposalWorkflow: { findUnique: vi.fn(), upsert: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));
const sess = vi.hoisted(() => ({ getUserFromToken: vi.fn() }));
vi.mock("@/lib/auth/session", async (orig) => ({ ...(await orig<object>()), ...sess }));
const scraper = vi.hoisted(() => ({ captureStoreIdentity: vi.fn(), fetchPhoto: vi.fn(async () => Buffer.from("x")) }));
vi.mock("@/lib/scraper/identity-extractor", () => scraper);
const providers = vi.hoisted(() => ({ getUserTextAi: vi.fn() }));
vi.mock("@/lib/ai/providers", () => providers);
const sdk = vi.hoisted(() => ({ generateText: vi.fn() }));
vi.mock("ai", async (orig) => ({ ...(await orig<object>()), ...sdk }));

import { GET, PATCH } from "@/app/api/previews/[id]/workflow/route";
import { POST as CAPTURE } from "@/app/api/previews/[id]/workflow/identity/route";
import { resetRateLimits } from "@/lib/net/rate-limit";
import { readEventStream } from "@/lib/sse/readEventStream";

const ctx = { params: Promise.resolve({ id: "abc" }) };
const req = (body?: unknown) =>
  new NextRequest("http://localhost/x", withSession({ method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }));
const patch = async (body: unknown) => {
  const res = await PATCH(req(body), ctx);
  return { status: res.status, json: await res.json() };
};
const briefing = {
  modeloNegocio: "varejo", publico: "mulheres", sentirEm5s: "couro", naoPodeMudar: "logo", direcaoCor: "manter",
  imagens: "atuais", versoes: "uma", problemaReal: "erra o número",
};
const raw: RawPage = {
  tipo: "home", url: "https://loja.com.br/", titulo: "Loja", fundos: [["#FFFFFF", 9], ["#112233", 3]], textos: [], fontes: [], botoes: [],
  logo: "https://cdn/l.png", menu: [], redes: [], tarja: "", links: [],
  linhas: Array.from({ length: 35 }, (_, i) => `frase verdadeira da loja ${i}`),
  imagens: [{ src: "https://cdn/a.jpg", alt: "", w: 900, h: 900 }],
};
const identity = buildIdentity([raw], [{ tipo: "home", url: raw.url }]);
const siteVoice = (n: number) => ({ frases: identity.frasesCandidatas.slice(0, n).map((f, i) => ({ id: i + 1, ...f, origem: "site" })) });

async function capture() {
  const res = await CAPTURE(req(), ctx);
  if (!res.headers.get("content-type")?.includes("event-stream")) return { status: res.status, events: [] };
  const events: Array<{ event: string; data: Record<string, unknown> }> = [];
  await readEventStream(res.body!, (e) => {
    events.push(e);
    return e.event === "done" || e.event === "error";
  });
  return { status: res.status, events };
}

beforeEach(() => {
  vi.clearAllMocks();
  resetRateLimits();
  stored = null;
  sess.getUserFromToken.mockResolvedValue(TEST_USERS.comercial);
  db.storePreview.findUnique.mockResolvedValue({
    id: "abc", ownerId: TEST_USERS.comercial.id, sourceUrl: "https://loja.com.br", extractedData: makeSampleExtracted(),
  });
  db.proposalWorkflow.findUnique.mockImplementation(async () => stored);
  db.proposalWorkflow.upsert.mockImplementation(async ({ update }: { update: object }) => (stored = JSON.parse(JSON.stringify({ ...stored, ...update }))));
  scraper.captureStoreIdentity.mockResolvedValue(identity);
  providers.getUserTextAi.mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("workflow: briefing", () => {
  it("começa vazio, salva rascunho e só aprova completo", async () => {
    expect(await (await GET(req(), ctx)).json()).toMatchObject({ stage: "briefing", briefing: null });
    const draft = await patch({ briefing: { publico: "x" }, approve: "briefing" });
    expect(draft.status).toBe(409);
    expect(draft.json.checks.briefing.erros.length).toBeGreaterThan(0);
    expect(stored).toMatchObject({ stage: "briefing", briefing: { publico: "x" } });
    expect((await patch({ briefing, approve: "briefing" })).json.stage).toBe("identidade");
  });
  it("não aprova nem captura a identidade antes do briefing", async () => {
    expect((await patch({ approve: "identidade" })).status).toBe(409);
    expect((await capture()).status).toBe(409);
    expect(scraper.captureStoreIdentity).not.toHaveBeenCalled();
  });
  it("recusa JSON inválido, campo com valor fora da lista e corpo enorme", async () => {
    expect((await patch({ briefing: { direcaoCor: "roxo" } })).status).toBe(400);
    expect((await PATCH(new NextRequest("http://localhost/x", withSession({ method: "POST", body: "{" })), ctx)).status).toBe(400);
    expect((await patch({ briefing: { publico: "x".repeat(210_000) } })).status).toBe(413);
  });
});

describe("workflow: identidade", () => {
  beforeEach(() => {
    stored = { stage: "identidade", briefing };
  });

  it("sem IA salva a captura e avisa; nenhuma frase entra sozinha", async () => {
    const { events } = await capture();
    expect(events.some((e) => e.event === "warning")).toBe(true);
    expect(events.at(-1)).toMatchObject({ event: "done", data: { voice: { frases: [] } } });
    expect(stored?.identity).toMatchObject({ logo: "https://cdn/l.png" });
  });

  it("com IA: frases literais com fonte e classe da foto; o usuário aprova", async () => {
    providers.getUserTextAi.mockResolvedValue({ provider: "google", modelId: "m", model: {}, supportsImageInput: true });
    sdk.generateText.mockResolvedValue({
      text: JSON.stringify({ frases: Array.from({ length: 32 }, (_, i) => i + 1), fotos: [{ n: 1, classe: "A", motivo: "campanha" }], desenhoMarca: "grotesca" }),
    });
    const { events } = await capture();
    expect(events.at(-1)?.data).toMatchObject({ identity: { desenhoMarca: "grotesca", fotos: [{ classe: "A" }] } });
    expect((events.at(-1)!.data.voice as { frases: unknown[] }).frases).toHaveLength(32);
    const ok = await patch({ approve: "identidade" });
    expect(ok.json.stage).toBe("referencias");
    // apagar frases depois de aprovada volta a etapa
    expect((await patch({ voice: siteVoice(5) })).json.stage).toBe("identidade");
  });

  it("recapturar não duplica frase nem troca a classe dada pelo usuário", async () => {
    providers.getUserTextAi.mockResolvedValue({ provider: "google", modelId: "m", model: {}, supportsImageInput: true });
    sdk.generateText.mockResolvedValue({ text: JSON.stringify({ frases: [1, 2], fotos: [{ n: 1, classe: "C" }] }) });
    await capture();
    await patch({ identity: { fotos: [{ url: "https://cdn/a.jpg", classe: "B" }] } });
    const { events } = await capture();
    expect(events.at(-1)?.data).toMatchObject({ identity: { fotos: [{ classe: "B" }] } });
    expect((events.at(-1)!.data.voice as { frases: unknown[] }).frases).toHaveLength(2);
  });

  it("IA que falha não perde a captura nem vaza a chave", async () => {
    providers.getUserTextAi.mockResolvedValue({ provider: "openai", modelId: "m", model: {}, supportsImageInput: false });
    sdk.generateText.mockRejectedValue(Object.assign(new Error("Incorrect API key: sk-abc123"), { statusCode: 401 }));
    const { events } = await capture();
    expect(events.at(-1)?.event).toBe("done");
    expect(JSON.stringify(events)).not.toContain("sk-abc123");
    expect(stored?.identity).toBeTruthy();
  });

  it("loja fora do ar: erro amigável e nada é gravado", async () => {
    scraper.captureStoreIdentity.mockRejectedValue(new Error("net::ERR_X http://interno"));
    const { events } = await capture();
    expect(events.at(-1)).toMatchObject({ event: "error" });
    expect(JSON.stringify(events)).not.toContain("interno");
    expect(db.proposalWorkflow.upsert).not.toHaveBeenCalled();
  });

  it("recusa frase inventada e não deixa editar o que foi medido", async () => {
    await capture();
    expect((await patch({ voice: { frases: [{ id: 1, frase: "inventada", fonte: "https://loja.com.br/", origem: "site" }] } })).status).toBe(400);
    const r = await patch({ identity: { logo: "https://evil/x.png", fotos: [{ url: "https://evil/y.jpg", classe: "A" }] } });
    expect(r.json.identity.logo).toBe("https://cdn/l.png");
    expect(r.json.identity.fotos).toHaveLength(1);
    expect(r.json.identity.fotos[0].classe).toBeUndefined();
  });
});
