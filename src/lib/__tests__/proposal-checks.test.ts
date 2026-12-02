import { describe, expect, it } from "vitest";
import { checkDelivery, isCream } from "@/lib/proposal/delivery-check";
import { historyFromRows, loadHistory } from "@/lib/proposal/history";
import { checkPlan, checkVoiceAndReferences, homeOrder } from "@/lib/proposal/plan-check";
import type { HistoryEntry, Plan, References, Voice } from "@/lib/proposal/schemas";
import { PlanSchema } from "@/lib/proposal/schemas";
import { sequenceRatio } from "@/lib/proposal/sequence-match";
import { DEFAULT_TASTE, formatTasteForPrompt, loadTaste } from "@/lib/proposal/taste";

const voice: Voice = {
  frases: Array.from({ length: 30 }, (_, i) => ({ id: i + 1, frase: `frase real ${i + 1}`, fonte: "Instagram 25/11" })),
};

const ref = (i: number, extra: Partial<References["referencias"][number]> = {}) => ({
  nome: `Ref ${i}`,
  url: `https://ref${i}.example`,
  tipo: "segmento",
  achada_em: "busca: botas couro loja",
  pagina_inteira: true,
  ideias: [],
  capturas: [`r${i}-1440.jpg`],
  blocos: Array.from({ length: 5 }, (_, j) => ({ ordem: j + 1, composicao: "x", funcao: "y" })),
  mecanismos: ["trocar foto ao passar o mouse", "índice gigante"],
  ...extra,
});

const references: References = {
  candidatas: Array.from({ length: 8 }, (_, i) => ({ nome: `C${i}`, url: `https://c${i}.example`, achada_em: "busca" })),
  referencias: [ref(1), ref(2), ref(3), ref(4, { tipo: "fora do segmento" })],
};

const htmlBlock = (over: Partial<Plan["blocos"][number]> = {}): Plan["blocos"][number] => ({
  id: "b1",
  tipo: "html",
  arquivo: "01-trena.html",
  mecanismo: "guia-medida",
  forma: "fita de trena correndo na base",
  duvida: "qual numeração escolher",
  evidencia: "ficha técnica do produto X",
  referencia: "R1.1",
  origem_titulo: "voz:3",
  so_desta_loja: "a trena é a ferramenta que a loja vende",
  ...over,
});

const plan = (blocos: Plan["blocos"], over: Partial<Plan> = {}): Plan =>
  PlanSchema.parse({
    ideia_central: "a loja mede tudo antes de vender",
    evidencia_ideia: ["ficha técnica", "legenda do Instagram 20/11"],
    esqueleto_de: "R2",
    o_que_do_esqueleto: "abertura de ponta a ponta e lista logo abaixo",
    blocos,
    ...over,
  });

const prior = (projeto: string, mecs: string[], data = "2026-11-20T00:00:00Z"): HistoryEntry => ({
  projeto,
  data,
  blocos: mecs.map((mecanismo) => ({ mecanismo })),
});

describe("sequenceRatio (difflib)", () => {
  it("dá o mesmo número do Python", () => {
    expect(sequenceRatio("abcd", "bcde")).toBeCloseTo(0.75);
    expect(sequenceRatio(["a", "b", "c", "x"], ["a", "c", "b", "x"])).toBeCloseTo(0.75);
    expect(sequenceRatio("tríptico de fotos que trocam", "tríptico de fotos trocando sozinhas")).toBeCloseTo(0.7301587);
    expect(sequenceRatio("", "")).toBe(1);
  });
});

describe("checkVoiceAndReferences", () => {
  it("libera voz e referências completas", () => {
    expect(checkVoiceAndReferences(voice, references).erros).toEqual([]);
  });

  it("site de fora do segmento que não abriu não cumpre a regra", () => {
    const refs = { ...references, referencias: [ref(1), ref(2), ref(3), ref(4), ref(5, { tipo: "fora do segmento", erro: "não abriu" })] };
    expect(checkVoiceAndReferences(voice, refs).erros).toEqual(["nenhuma referência de fora do segmento"]);
  });

  it("barra voz curta, sem fonte ou repetida, e referências sem busca real", () => {
    const r = checkVoiceAndReferences(
      { frases: [{ id: 1, frase: "oi", fonte: "" }, { id: 2, frase: "Oi", fonte: "ig" }, { id: 3, frase: "oi", fonte: "ig" }] },
      { candidatas: [], referencias: [ref(1, { achada_em: "" })] },
    );
    expect(r.erros.join("\n")).toMatch(/2 frase\(s\).*mínimo é 30/);
    expect(r.erros).toContain("voz tem frase repetida");
    expect(r.erros.join("\n")).toMatch(/memória não conta/);
    expect(r.erros).toContain("nenhuma referência de fora do segmento");
    expect(r.erros.join("\n")).toMatch(/1 referência\(s\) com página inteira/);
  });
});

describe("checkPlan", () => {
  const base = { voice, references, history: [prior("Loja A", ["lista", "produto-em-foco", "lista"])] };

  it("libera um plano bem formado", () => {
    const r = checkPlan({ ...base, plan: plan([htmlBlock(), { id: "l1", tipo: "lista" }, { id: "n", tipo: "newsletter" }]) });
    expect(r.erros).toEqual([]);
  });

  it("barra mais de 3 blocos HTML e menos da metade nascidos de referência", () => {
    const mecs = ["guia-medida", "videos", "lema", "historia-marca"];
    const blocks = mecs.map((m, i) => htmlBlock({ id: `b${i}`, mecanismo: m, referencia: i === 0 ? "R1" : "" }));
    const e = checkPlan({ ...base, plan: plan(blocks) }).erros.join("\n");
    expect(e).toMatch(/4 blocos HTML; o máximo é 3/);
    expect(e).toMatch(/só 1 de 4 blocos HTML nascem de uma referência/);
  });

  it("barra mecanismo saturado (3 dos últimos 6) e aceita com autorização real", () => {
    const history = ["A", "B", "C"].map((p, i) => prior(p, ["videos", "lista"], `2026-11-2${i}T00:00:00Z`));
    const blocked = checkPlan({ ...base, history, plan: plan([htmlBlock({ mecanismo: "videos" })]) });
    expect(blocked.erros.join("\n")).toMatch(/"videos" já está em 3 dos últimos 3 projetos/);
    const ok = checkPlan({
      ...base,
      history,
      plan: plan([htmlBlock({ mecanismo: "videos", autorizado: "deixa só os vídeos" })]),
    });
    expect(ok.erros.join("\n")).not.toMatch(/videos/);
  });

  it("navegação por categoria e benefícios só com pedido do usuário", () => {
    const e = checkPlan({
      ...base,
      plan: plan([htmlBlock({ mecanismo: "navegar-categoria" }), { id: "bf", tipo: "beneficios" }]),
    }).erros.join("\n");
    expect(e).toMatch(/"navegar-categoria" não entra por padrão/);
    expect(e).toMatch(/bf: faixa de benefícios/);
  });

  it("barra ordem da home 62%+ igual a uma anterior", () => {
    const history = [prior("Loja A", ["banner", "guia-medida", "lista", "lista", "newsletter"])];
    const e = checkPlan({
      ...base,
      history,
      plan: plan([{ id: "bn", tipo: "banner" }, htmlBlock(), { id: "l", tipo: "lista" }]),
    }).erros.join("\n");
    expect(e).toMatch(/ordem da home 100% igual à de Loja A/);
  });

  it("barra forma quase igual, título sem origem, voz inexistente e mecanismo fora do vocabulário", () => {
    const history = [{ projeto: "Loja B", data: "2026-11-01T00:00:00Z", blocos: [{ mecanismo: "guia-medida", forma: "fita de trena correndo na base" }] }];
    const e = checkPlan({
      ...base,
      history,
      plan: plan([
        htmlBlock(),
        htmlBlock({ id: "b2", mecanismo: "lema", origem_titulo: "inventado" }),
        htmlBlock({ id: "b3", mecanismo: "videos", origem_titulo: "voz:99" }),
        htmlBlock({ id: "b4", mecanismo: "carrossel-legal" }),
      ], { autorizado_mais_blocos: "pode usar quatro" }),
    }).erros.join("\n");
    expect(e).toMatch(/b1: forma quase igual à de Loja B/);
    expect(e).toMatch(/b2: título sem origem/);
    expect(e).toMatch(/b3: origem_titulo voz:99 não existe/);
    expect(e).toMatch(/b4: mecanismo "carrossel-legal" fora do vocabulário/);
  });

  it("aceita mecanismo novo com parecido_com e barra mecanismo duplicado", () => {
    const e = checkPlan({
      ...base,
      plan: plan([
        htmlBlock({ mecanismo: "novo:régua de altura na parede", parecido_com: "guia-medida", forma: "régua vertical" }),
        htmlBlock({ id: "b2", forma: "tabela que desliza" }),
      ]),
    }).erros.join("\n");
    expect(e).toMatch(/b2: dois blocos com o mesmo mecanismo "guia-medida"/);
    expect(e).not.toMatch(/b1:/);
  });

  it("exige esqueleto de referência existente, 2 evidências e abertura escolhida quando pedido", () => {
    const e = checkPlan({
      ...base,
      requireChosenOpening: true,
      plan: plan([htmlBlock()], { esqueleto_de: "R9", evidencia_ideia: ["só uma"] }),
    }).erros.join("\n");
    expect(e).toMatch(/esqueleto_de/);
    expect(e).toMatch(/2 evidências/);
    expect(e).toMatch(/abertura_escolhida/);
  });

  it("histórico vazio barra, salvo na primeira proposta", () => {
    const p = plan([htmlBlock()]);
    expect(checkPlan({ ...base, history: [], plan: p }).erros.join("\n")).toMatch(/histórico de blocos vazio/);
    expect(checkPlan({ ...base, history: [], plan: p, firstProject: true }).erros).toEqual([]);
  });

  it("homeOrder ignora newsletter, junta listas vizinhas e trata benefícios como condições", () => {
    expect(homeOrder(["banner", "lista", "lista", "beneficios", "newsletter"].map((mecanismo) => ({ mecanismo })))).toEqual([
      "banner",
      "lista",
      "condicoes",
    ]);
  });
});

describe("historyFromRows", () => {
  it("converte planos gravados e ignora a proposta atual e planos vazios", () => {
    const rows = [
      { previewId: "atual", plan: plan([htmlBlock()]), updatedAt: new Date("2026-11-20"), storeName: "Atual" },
      { previewId: "p1", plan: plan([htmlBlock(), { id: "l", tipo: "lista" }]), updatedAt: new Date("2026-11-10"), storeName: "Loja A" },
      { previewId: "p2", plan: null, updatedAt: new Date("2026-11-11"), storeName: "Loja B" },
    ];
    expect(historyFromRows(rows, "atual")).toEqual([
      {
        projeto: "Loja A",
        data: "2026-11-10T00:00:00.000Z",
        blocos: [{ mecanismo: "guia-medida", forma: "fita de trena correndo na base" }, { mecanismo: "lista" }],
      },
    ]);
  });

  it("data é a do plano (geradoEm): gravar outra etapa da outra proposta não a tira do histórico", () => {
    const before = new Date("2026-11-20T00:00:00Z");
    const rows = [
      // plano gerado antes, mas a linha foi gravada depois (aberturas, home...)
      { previewId: "p1", plan: plan([htmlBlock()], { geradoEm: "2026-11-10T00:00:00.000Z" }), updatedAt: new Date("2026-11-25"), storeName: "Loja A" },
      // plano gerado depois do atual: fica fora mesmo com a linha antiga
      { previewId: "p2", plan: plan([htmlBlock()], { geradoEm: "2026-11-21T00:00:00.000Z" }), updatedAt: new Date("2026-11-01"), storeName: "Loja B" },
      // sem geradoEm: vale a gravação da linha
      { previewId: "p3", plan: plan([htmlBlock()]), updatedAt: new Date("2026-11-12"), storeName: "Loja C" },
    ];
    const h = historyFromRows(rows, "atual", before);
    expect(h.map((e) => [e.projeto, e.data])).toEqual([
      ["Loja A", "2026-11-10T00:00:00.000Z"],
      ["Loja C", "2026-11-12T00:00:00.000Z"],
    ]);
  });

  it("firstProject sai do mesmo conjunto do histórico: plano inválido ou sem blocos não trava a etapa", async () => {
    const rows = [
      { previewId: "p1", plan: { blocos: "lixo" }, updatedAt: new Date("2026-11-10"), preview: { storeName: "Loja A" } },
      { previewId: "p2", plan: plan([]), updatedAt: new Date("2026-11-11"), preview: { storeName: "Loja B" } },
    ];
    const db = { proposalWorkflow: { findMany: async () => rows } } as unknown as Parameters<typeof loadHistory>[0];
    const loaded = await loadHistory(db, "atual");
    expect(loaded).toEqual({ history: [], firstProject: true });
    const p = plan([htmlBlock()]);
    expect(checkPlan({ voice, references, plan: p, ...loaded }).erros.join()).not.toMatch(/histórico de blocos vazio/);
    // com um plano válido de outra proposta, não é a primeira
    const withValid = [...rows, { previewId: "p3", plan: plan([htmlBlock()]), updatedAt: new Date("2026-11-12"), preview: { storeName: "Loja C" } }];
    const db2 = { proposalWorkflow: { findMany: async () => withValid } } as unknown as Parameters<typeof loadHistory>[0];
    expect((await loadHistory(db2, "atual")).firstProject).toBe(false);
  });
});

describe("checkDelivery", () => {
  const store = {
    prefixo: "gf",
    fontes: { titulo: "Fraunces", texto: "Fraunces" },
    tema: { "body-background": "#F7F2EA", "body-foreground": "#17191C", "btn-primary-background": "#FFD400", "btn-primary-color": "#FFFFFF" },
  };

  it("acusa sinais de IA e contraste baixo", () => {
    const html = `<style>.gf-a{font-family:'Syne',sans-serif;background:#FBF8F3}</style>
      <header><input type="search"></header>
      <h2>Feita para <em>durar</em></h2>
      <p>Descubra a coleção →</p>
      <p>Procurando o presente ideal? Temos opções</p>`;
    const r = checkDelivery(html, store, { cliente: true });
    expect(r.erros.join("\n")).toMatch(/contraste insuficiente em btn-primary-color/);
    expect(r.erros.join("\n")).toMatch(/header contém <input>/);
    const w = r.avisos.join("\n");
    expect(w).toMatch(/palavra destacada/);
    expect(w).toMatch(/fonte de título "Fraunces"/);
    expect(w).toMatch(/fonte "syne"/);
    expect(w).toMatch(/fonte declarada e não carregada.*syne/);
    expect(w).toMatch(/fundo creme/);
    expect(w).toMatch(/seta/);
    expect(w).toMatch(/"descubra"/);
    expect(w).toMatch(/pergunta retórica/);
  });

  it("barra TODO e placeholder na página do cliente", () => {
    const r = checkDelivery("<p>{{nome}}</p><p>TODO(content)</p>", {}, { cliente: true });
    expect(r.erros).toHaveLength(2);
  });

  it("não acusa fonte carregada por @import nem página limpa", () => {
    const html = `<style>@import url('https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap');
      .gf-t{font-family:'Archivo Black',var(--title-font-family)}</style><h2>Botas de couro</h2><p>Até 4x sem juros</p>`;
    expect(checkDelivery(html, { prefixo: "gf" }, { cliente: true })).toEqual({ erros: [], avisos: [] });
  });

  it("isCream reconhece papel quente e não branco puro", () => {
    expect(isCream("#F4F1EA")).toBe(true);
    expect(isCream("#FFFFFF")).toBe(false);
  });
});

describe("taste", () => {
  it("o prompt leva reprovado e aprovado, mas não pedido de uma loja só", () => {
    const p = formatTasteForPrompt(DEFAULT_TASTE);
    expect(p).toMatch(/Reprovado:/);
    expect(p).toMatch(/fita métrica/);
    expect(p).not.toMatch(/painéis grandes que crescem no hover/);
  });

  it("loadTaste semeia a tabela vazia uma vez", async () => {
    let rows: Array<{ kind: string; principle: string; reason: string; createdAt: Date }> = [];
    const db = {
      tasteVerdict: {
        findMany: async () => rows,
        createMany: async ({ data }: { data: typeof DEFAULT_TASTE }) => {
          rows = data.map((d) => ({ ...d, createdAt: new Date() }));
          return { count: data.length };
        },
        count: async () => rows.length,
      },
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    };
    const first = await loadTaste(db as never);
    expect(first).toHaveLength(DEFAULT_TASTE.length);
    rows.push({ kind: "estranho", principle: "x", reason: "y", createdAt: new Date() });
    expect(await loadTaste(db as never)).toHaveLength(DEFAULT_TASTE.length);
  });

  it("duas leituras simultâneas da tabela vazia semeiam uma vez só", async () => {
    let rows: Array<{ kind: string; principle: string; reason: string; createdAt: Date }> = [];
    let createMany = 0;
    let queue: Promise<unknown> = Promise.resolve();
    const tick = () => new Promise((r) => setTimeout(r, 1));
    const tasteVerdict = {
      findMany: async () => (await tick(), [...rows]),
      count: async () => (await tick(), rows.length),
      createMany: async ({ data }: { data: typeof DEFAULT_TASTE }) => {
        createMany++;
        await tick();
        rows = [...rows, ...data.map((d) => ({ ...d, createdAt: new Date() }))];
        return { count: data.length };
      },
    };
    // Transação serializada, como o banco faz com quem escreve
    const db = {
      tasteVerdict,
      $transaction: (fn: (tx: unknown) => Promise<unknown>) => {
        const run = queue.then(() => fn({ tasteVerdict }));
        queue = run.catch(() => undefined);
        return run;
      },
    };
    const [a, b] = await Promise.all([loadTaste(db as never), loadTaste(db as never)]);
    expect(createMany).toBe(1);
    expect(a).toHaveLength(DEFAULT_TASTE.length);
    expect(b).toHaveLength(DEFAULT_TASTE.length);
  });

  it("repetidos (mesmo tipo e princípio) saem da leitura e do prompt", async () => {
    const dup = [...DEFAULT_TASTE, ...DEFAULT_TASTE.map((t) => ({ ...t, principle: t.principle.toUpperCase() }))];
    const db = {
      tasteVerdict: { findMany: async () => dup.map((d) => ({ ...d, createdAt: new Date() })) },
      $transaction: async () => undefined,
    };
    expect(await loadTaste(db as never)).toHaveLength(DEFAULT_TASTE.length);
    const p = formatTasteForPrompt(dup);
    expect(p.match(/fita métrica/gi)).toHaveLength(1);
  });
});
