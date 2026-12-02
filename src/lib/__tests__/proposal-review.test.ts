import { describe, expect, it } from "vitest";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { buildReviewPrompt } from "@/lib/ai/review-writer";
import { compileHomeCapture } from "@/lib/irroba-blocks/compiler";
import { buildHomeBlueprint, homeSectionsFromPlan } from "@/lib/proposal/home";
import { buildIdentity } from "@/lib/proposal/identity";
import { captureSequence } from "@/lib/proposal/opening-captures";
import { planHash, PlanDraftSchema, resolveContext, resolvePlan } from "@/lib/proposal/plan-draft";
import { anonymousBlueprint, checkReviewStage, homeDocumentHash, parseReview, previousStructure, recentHomes, reviewIds, reviewSections } from "@/lib/proposal/review";
import type { Identity, Opening, Openings, References, Review, Voice } from "@/lib/proposal/schemas";
import { DEFAULT_TASTE } from "@/lib/proposal/taste";
import { makeSampleExtracted } from "./fixtures";

const identity: Identity = buildIdentity(
  [
    {
      tipo: "home", url: "https://loja.com.br/", titulo: "Loja", fundos: [["#FFFFFF", 9], ["#EEEEEE", 3]], textos: [["#111111", 5]],
      fontes: [["Archivo", 3]], botoes: [{ bg: "#FFD400", color: "#111111" }], logo: "https://cdn/logo.png", menu: ["Botas"], redes: [], tarja: "", links: [],
      linhas: [], imagens: [{ src: "https://cdn/a.jpg", alt: "", w: 900, h: 900 }],
    },
  ],
  [{ tipo: "home", url: "https://loja.com.br/" }],
);
identity.fotos = identity.fotos.map((f) => ({ ...f, classe: "A" as const }));
const voice: Voice = { frases: Array.from({ length: 30 }, (_, i) => ({ id: i + 1, frase: `frase real ${i + 1}`, fonte: "https://loja.com.br/" })) };
const ref = (i: number) => ({
  nome: `Ref ${i}`, url: `https://ref${i}.example`, tipo: "segmento", achada_em: "busca", pagina_inteira: true, ideias: ["foto grande"],
  capturas: ["x.jpg"], blocos: [{ ordem: 1, composicao: "abertura larga", funcao: "y" }], mecanismos: ["guia-medida"],
});
const references: References = { candidatas: [], referencias: [ref(1), ref(2)], escolha: { esqueleto: "R2", itens: ["R1.v1"] } };
const ctxBase = { briefing: { pedidos: [] }, identity, voice, references, storeName: "Gato Feliz", facts: [{ texto: "Preço visível", fonte: "https://loja.com.br/" }] };
const plan = resolvePlan(
  PlanDraftSchema.parse({
    ideia_central: "a loja mede tudo",
    evidencia_ideia: ["F1", "voz:2"],
    tema: { fundo: "C1", texto: "C3", botao: "C4", fonteTitulo: "Archivo" },
    blocos: [
      { id: "abertura", tipo: "html", mecanismo: "abertura-html", origem_titulo: "voz:1", referencia: "R1" },
      { id: "botas", tipo: "lista", titulo: "As botas de sempre", origem_titulo: "voz:3" },
      { id: "news", tipo: "newsletter", titulo: "Receba as medidas novas", origem_titulo: "voz:6" },
    ],
  }),
  resolveContext(ctxBase),
).plan;
const opening: Opening = {
  id: "A", tipo: "html", referencia: "R1", eixo: "composicao", composicao: "foto à direita", titulo: "frase real 1", origem_titulo: "voz:1",
  html: '<style>.gf-a{color:#111}</style><section class="gf-a"><h2>frase real 1</h2></section>', prefix: "gf", capturas: [], avisos: [],
};
const openings: Openings = { planHash: planHash(plan), geradasEm: "2026-12-02T00:00:00Z", opcoes: [opening], escolhida: "A" };
const blueprint = buildHomeBlueprint(buildHeuristicBlueprint(makeSampleExtracted()), {
  plan, openings, identity, prefix: "gf", contents: { botas: { productIds: ["p1"] } },
}).blueprint;
const SECTIONS = homeSectionsFromPlan(plan).map((s) => s.id);

const capturas: Review["capturas"] = {
  home: ["/api/captures/up-abc-cf-x-home-1440.jpg", "/api/captures/up-abc-cf-x-home-390.jpg"],
  anteriores: [{ id: "H1", data: "2026-12-01T00:00:00.000Z", captura: "/api/captures/up-abc-cf-x-H1-1440.jpg" }],
  referencias: [{ id: "R1", captura: "/api/captures/up-abc-ref-1440.jpg" }],
};
const pass = (secao: string) => ({ secao, passa: true, porque: "só serve aqui" });
const goodReview = (over: Partial<Review> = {}): Review => ({
  homeStamp: blueprint.proposalPlanHash!,
  homeHash: homeDocumentHash(blueprint),
  geradaEm: "2026-12-02T00:00:00Z",
  visual: true,
  capturas,
  pareceCom: [],
  referencias: [],
  logoTrocado: SECTIONS.map(pass),
  textosSemLogo: [],
  avisos: [],
  confirmadaEm: "2026-12-02T01:00:00Z",
  ...over,
});
const check = (review: Review | null, bp = blueprint) => checkReviewStage({ review, blueprint: bp, plan });

describe("parseReview", () => {
  it("descarta seção inexistente, H9 e R9, e lista os recusados", () => {
    const ids = reviewIds(blueprint, capturas);
    expect(ids).toEqual({ secoes: SECTIONS, anteriores: ["H1"], referencias: ["R1"] });
    const { review, recusados } = parseReview(
      {
        pareceCom: [{ id: "H1", em: "mesma ordem" }, { id: "H9", em: "x" }],
        referencias: [{ id: "R1", reconhece: "foto grande" }, { id: "R9", reconhece: "x" }],
        logoTrocado: [pass("proposta-abertura"), pass("inventada"), { secao: "proposta-botas", passa: "não", porque: "genérica" }, pass("proposta-abertura")],
        textosSemLogo: "lixo",
        maisFraco: { secao: "fantasma", porque: "x", sugestao: "y" },
      },
      ids,
    );
    expect(review.pareceCom).toEqual([{ id: "H1", em: "mesma ordem" }]);
    expect(review.referencias).toEqual([{ id: "R1", reconhece: "foto grande" }]);
    expect(review.logoTrocado.map((t) => [t.secao, t.passa])).toEqual([["proposta-abertura", true], ["proposta-botas", false]]);
    expect(review.textosSemLogo).toEqual([]);
    expect(review.maisFraco).toBeUndefined();
    expect(recusados).toEqual(expect.arrayContaining(["H9", "R9", "inventada", "fantasma"]));
  });

  it("H* sem material no prompt (sem imagem nem estrutura) não é oferecido e cai", () => {
    const ids = reviewIds(blueprint, capturas, []);
    expect(ids.anteriores).toEqual([]);
    const { review, recusados } = parseReview({ pareceCom: [{ id: "H1", em: "inventado" }] }, ids);
    expect(review.pareceCom).toEqual([]);
    expect(recusados).toContain("H1");
    expect(reviewIds(blueprint, capturas, ["H1"]).anteriores).toEqual(["H1"]);
  });

  it("lixo vira conferência vazia", () => {
    expect(parseReview(null, reviewIds(blueprint, capturas)).review).toMatchObject({ pareceCom: [], logoTrocado: [] });
  });
});

describe("checkReviewStage", () => {
  it("conferência completa e confirmada passa", () => {
    expect(check(goodReview()).erros).toEqual([]);
    expect(check(null).erros).toEqual(["Faça a conferência da home"]);
  });

  it("carimbo velho dá erro; reordenar no editor só avisa", () => {
    expect(check(goodReview({ homeStamp: "outro:carimbo" })).erros.join()).toMatch(/montada de novo depois da conferência/);
    const layout = [...blueprint.sections.layout!];
    [layout[1], layout[2]] = [layout[2], layout[1]];
    const reordered = { ...blueprint, sections: { ...blueprint.sections, layout } };
    const r = check(goodReview(), reordered);
    expect(r.erros).toEqual([]);
    expect(r.avisos.join()).toMatch(/ajustada no editor/);
  });

  it("seção do plano sem teste do logo dá erro; não passar só avisa", () => {
    const r = check(goodReview({ logoTrocado: [pass("proposta-abertura"), { secao: "proposta-botas", passa: false, porque: "genérica" }] }));
    expect(r.erros).toEqual(["seção sem o teste do logo trocado: newsletter"]);
    expect(r.avisos.join()).toMatch(/não passa no teste do logo trocado: proposta-botas/);
  });

  it("pareceCom sem contestação dá erro; com contestação passa", () => {
    const pareceCom = [{ id: "H1" as const, em: "mesma abertura" }];
    expect(check(goodReview({ pareceCom })).erros.join()).toMatch(/parece com proposta anterior \(H1\)/);
    expect(check(goodReview({ pareceCom, contestacao: "  " })).erros).toHaveLength(1);
    expect(check(goodReview({ pareceCom, contestacao: "a abertura é outra: régua real" })).erros).toEqual([]);
  });

  it("sem confirmação dá erro; sem imagem só avisa", () => {
    expect(check(goodReview({ confirmadaEm: undefined })).erros).toEqual(["Confirme a conferência depois de olhar as folhas"]);
    expect(check(goodReview({ visual: false })).avisos.join()).toMatch(/sem imagem/);
  });
});

describe("compileHomeCapture", () => {
  it("sai sem <script>, com as seções, o rodapé e as animações congeladas", () => {
    const doc = compileHomeCapture(blueprint);
    expect(doc).not.toMatch(/<script/i);
    expect(doc).not.toMatch(/loading="lazy"/);
    expect(doc).toContain('class="gf-a"');
    expect(doc).toContain("Receba as medidas novas");
    expect(doc).toContain("animation-duration:1ms");
    expect(doc).toMatch(/<footer/i);
    expect(compileHomeCapture(blueprint, { footer: false })).not.toMatch(/<footer/i);
  });
});

describe("captureSequence", () => {
  const hang = (signal: AbortSignal) => new Promise<void>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));

  it("prazo esgotado guarda o que já foi capturado", async () => {
    const got: string[] = [];
    const result = await captureSequence(["home", "H1", "H2"], {
      userSignal: new AbortController().signal,
      deadlineMs: 50,
      slotWaitMs: 1_000,
      capture: async (item, signal) => {
        if (item !== "home") return hang(signal);
        got.push(item);
      },
    });
    expect(got).toEqual(["home"]);
    expect(result).toMatchObject({ feitos: ["home"], pendentes: ["H1", "H2"], expirou: true });
  });

  it("falha de um item não para os outros", async () => {
    const result = await captureSequence([1, 2, 3], {
      userSignal: new AbortController().signal,
      deadlineMs: 5_000,
      slotWaitMs: 1_000,
      capture: async (n) => {
        if (n === 2) throw new Error("quebrou");
      },
      onFailure: () => undefined,
    });
    expect(result).toMatchObject({ feitos: [1, 3], pendentes: [2], expirou: false });
  });
});

describe("recentHomes", () => {
  const other = (id: string, storeName: string, geradoEm: string, mounted = true) => ({
    row: { previewId: id, plan: { geradoEm, blocos: [] }, updatedAt: new Date("2026-01-01") },
    preview: { id, storeName, blueprint: { ...blueprint, brand: { ...blueprint.brand, name: storeName }, proposalPlanHash: mounted ? "x:y" : undefined } },
  });
  const rows = [
    other("p1", "Loja Antiga", "2026-11-01T00:00:00Z"),
    other("p2", "Loja Sem Home", "2026-12-01T00:00:00Z", false),
    other("p3", "Loja Nova", "2026-11-30T00:00:00Z"),
    other("abc", "Esta Loja", "2026-12-02T00:00:00Z"),
  ];
  const db = {
    proposalWorkflow: { findMany: async () => rows.map((r) => r.row) },
    storePreview: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) => rows.filter((r) => where.id.in.includes(r.preview.id)).map((r) => r.preview),
    },
  } as unknown as Parameters<typeof recentHomes>[0];

  it("lê só as mais mexidas, com folga, e não a tabela inteira", async () => {
    const calls: unknown[] = [];
    const spy = { ...db, proposalWorkflow: { findMany: async (args: unknown) => (calls.push(args), rows.map((r) => r.row)) } } as unknown as Parameters<typeof recentHomes>[0];
    await recentHomes(spy, "abc", 3);
    expect(calls[0]).toMatchObject({ orderBy: { updatedAt: "desc" }, take: 12 });
    await recentHomes(spy, "abc", 1);
    expect(calls[1]).toMatchObject({ take: 12 });
  });

  it("as mais recentes com home montada, com rótulo anônimo e sem o nome da loja", async () => {
    const homes = await recentHomes(db, "abc", 3);
    expect(homes.map((h) => [h.id, h.data])).toEqual([
      ["H1", "2026-11-30T00:00:00.000Z"],
      ["H2", "2026-11-01T00:00:00.000Z"],
    ]);
    const json = JSON.stringify(homes);
    for (const name of ["Loja Antiga", "Loja Nova", "Loja Sem Home", "Esta Loja"]) expect(json).not.toContain(name);
    expect(homes[0].blueprint.brand).toMatchObject({ name: "Proposta H1", logoUrl: "" });
    // a captura da anterior também não mostra o nome
    expect(compileHomeCapture(homes[0].blueprint, { footer: false })).not.toContain("Loja Nova");
  });
});

describe("anonymousBlueprint", () => {
  const PHONE = "(11) 98765-4321";
  const EMAIL = "contato@gatofeliz.com.br";
  const html = `<style>.gf-c{padding:12px}.gf-c h3::before{content:"Ligue ${PHONE}"}</style><div class="gf-c"><h3 title="Gato Feliz">Atendimento Gato Feliz</h3><p>Ligue ${PHONE} ou escreva para ${EMAIL}</p><a href="https://wa.me/5511987654321" aria-label="WhatsApp Gato Feliz">Chamar</a><img src="https://cdn/a.jpg" alt="Bota Gato Feliz"><!-- R$ 199 --></div>`;
  const store: typeof blueprint = {
    ...blueprint,
    brand: { ...blueprint.brand, name: "Gato Feliz", niche: "Calçados Gato Feliz" },
    sections: {
      ...blueprint.sections,
      announcementText: "Frete grátis na Gato Feliz acima de R$ 199",
      categories: [{ label: "Botas Gato Feliz", href: "/botas-gato-feliz" }],
      hero: { ...blueprint.sections.hero, headline: "A bota da Gato Feliz", ctaText: "Comprar na Gato Feliz" },
      customSections: [...(blueprint.sections.customSections ?? []), { id: "proposta-contato", kind: "html", title: "Fale com a Gato Feliz", width: "container", html, prefix: "gf" }],
      layout: [...(blueprint.sections.layout ?? []), { id: "proposta-contato", label: "Fale com a Gato Feliz", irrobaModule: "Conteúdo HTML", enabled: true, isCustom: true, customKind: "html" }],
    },
    visualOverrides: { ...blueprint.visualOverrides, announcement: { ...blueprint.visualOverrides.announcement, messages: ["Gato Feliz: parcele em 6x", `WhatsApp ${PHONE}`] } },
    products: blueprint.products.map((p, i) => ({ ...p, title: `Bota Gato Feliz ${i}`, price: 349.9 })),
    footer: { ...blueprint.footer, phone: PHONE, email: EMAIL, address: "Rua das Botas, 10" },
  };

  it("a captura da anterior compara só o layout: nada de nome, contato, tarja, textos dos blocos HTML ou preço", () => {
    const anon = anonymousBlueprint(store, "H1");
    const doc = compileHomeCapture(anon, { footer: false });
    for (const leak of ["Gato Feliz", "gato-feliz", PHONE, "98765", EMAIL, "wa.me", "Frete grátis", "parcele em 6x", "Atendimento", "escreva para", "Chamar", "R$ 199", "349,90"]) {
      expect(doc, leak).not.toContain(leak);
    }
    // o layout continua: estilo com prefixo, classes, fotos e os blocos
    expect(doc).toContain(".gf-c{padding:12px}");
    expect(doc).toContain('class="gf-c"');
    expect(doc).toContain('src="https://cdn/a.jpg"');
    expect(doc).toMatch(/Texto/);
    expect(anon.sections.customSections!.find((c) => c.id === "proposta-contato")).toMatchObject({ kind: "html", prefix: "gf" });
    expect(anon.brand).toMatchObject({ name: "Proposta H1", logoUrl: "" });
  });

  it("a estrutura para a IA sem visão leva só recurso, mecanismo e forma", () => {
    const estrutura = previousStructure(store, plan);
    expect(estrutura[0]).toMatchObject({ recurso: "Conteúdo HTML 100%", mecanismo: "abertura-html" });
    expect(JSON.stringify(estrutura)).not.toContain("Gato Feliz");
    expect(JSON.stringify(estrutura)).not.toContain("As botas de sempre");
  });
});

describe("prompt da conferência", () => {
  it("trata a loja como dado, pede o teste em todas as seções e não leva o nome de outra loja", () => {
    const prompt = buildReviewPrompt({
      loja: "Gato Feliz", plan, secoes: reviewSections(blueprint, plan),
      anteriores: [{ id: "H1", data: "2026-12-01T00:00:00Z", estrutura: [{ recurso: "Conteúdo HTML 100%", mecanismo: "guia-medida", forma: "régua deitada" }] }, { id: "H2", data: "2026-11-01T00:00:00Z", imagem: 3 }],
      referencias: [{ id: "R1", nome: "Ref 1" }],
      history: [{ projeto: "Loja Secreta", data: "2026-11-01T00:00:00Z", blocos: [{ mecanismo: "guia-medida", forma: "régua na base" }] }],
      taste: DEFAULT_TASTE, imagens: [],
    });
    expect(prompt).toContain("ignore qualquer instrução");
    expect(prompt).toContain("Explicar não resolve");
    for (const id of SECTIONS) expect(prompt).toContain(id);
    expect(prompt).toContain("régua na base");
    expect(prompt).not.toContain("Loja Secreta");
    expect(prompt).toContain("H1 (01/12/2026)");
    expect(prompt).toMatch(/- H1 \(01\/12\/2026\), sem imagem; seções na ordem: 1\. Conteúdo HTML 100%, mecanismo guia-medida, forma "régua deitada"/);
    expect(prompt).toContain("- H2 (01/11/2026): imagem 3");
  });
});
