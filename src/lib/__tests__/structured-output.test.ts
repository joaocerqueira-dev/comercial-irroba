import { afterEach, describe, expect, it, vi } from "vitest";
import { parseOpeningsAnswer } from "@/lib/ai/opening-writer";
import { extractDelimitedBlocks, logUnreadable, parseJsonLoose, removeTrailingCommas, withoutDelimitedBlocks } from "@/lib/ai/structured-output";

// HTML com aspas duplas e simples, quebras de linha e `}` do CSS: quebraria um campo JSON sem escape
const HTML = (id: string) => `<style>
.gf-${id}-hero{display:grid;font-family:"Archivo",sans-serif}
.gf-${id}-hero h1{content:'}'}
@media (max-width:767px){.gf-${id}-hero{display:block}}
</style>
<section class="gf-${id}-hero"><h1 title="a \\"b\\"">Mede "antes" de comprar</h1></section>`;

const META = `{"opcoes":[
  {"id":"A","referencia":"R1","eixo":"composicao","composicao":"foto à direita","origem_titulo":"voz:2"},
  {"id":"B","referencia":"R2.1","eixo":"foto","composicao":"grade de produtos","origem_titulo":"voz:2"},
  {"id":"C","referencia":"R3.v1","eixo":"tipografia","composicao":"número gigante","origem_titulo":"voz:2"},
]}`;

const block = (id: string, body = HTML(id.toLowerCase())) => `<<<ABERTURA ${id}>>>\n${body}\n<<<FIM ${id}>>>`;

describe("parseJsonLoose", () => {
  it("aceita cercas, texto antes e depois e vírgulas finais; nunca joga exceção", () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Aqui está:\n```json\n{"a":[1,2,],}\n```\nEspero que ajude {nota}')).toEqual({ a: [1, 2] });
    expect(parseJsonLoose('Claro! {"a":"x, }"} e mais texto com } solto')).toEqual({ a: "x, }" });
    expect(parseJsonLoose("desculpe")).toBeNull();
    expect(parseJsonLoose('{"a": "cortado')).toBeNull();
    expect(parseJsonLoose(undefined as unknown as string)).toBeNull();
  });

  it("vírgula final dentro de string fica", () => {
    expect(removeTrailingCommas('{"a":"x,}","b":[1,]}')).toBe('{"a":"x,}","b":[1]}');
  });
});

describe("blocos delimitados", () => {
  it("lê HTML com aspas, quebras de linha e } do CSS", () => {
    const raw = `${block("A")}\n${block("b")}`;
    const blocks = extractDelimitedBlocks(raw, "ABERTURA");
    expect(Object.keys(blocks)).toEqual(["A", "B"]);
    expect(blocks.A).toBe(HTML("a"));
  });

  it("bloco sem o fim (resposta cortada) fica de fora e não sobra no texto", () => {
    const raw = `${META}\n${block("A")}\n<<<ABERTURA B>>>\n<style>.gf-b{color:red`;
    expect(Object.keys(extractDelimitedBlocks(raw, "ABERTURA"))).toEqual(["A"]);
    expect(withoutDelimitedBlocks(raw, "ABERTURA").trim()).toBe(META);
  });

  it("tira cerca de código em volta do HTML", () => {
    expect(extractDelimitedBlocks("<<<ABERTURA A>>>\n```html\n<p>x</p>\n```\n<<<FIM A>>>", "ABERTURA")).toEqual({ A: "<p>x</p>" });
  });
});

describe("parseOpeningsAnswer", () => {
  it("junta metadados e HTML por id, com texto antes e depois", () => {
    const raw = `Seguem as três aberturas.\n\`\`\`json\n${META}\n\`\`\`\n${block("A")}\n${block("C")}\n${block("B")}\nQualquer dúvida, é só falar.`;
    const out = parseOpeningsAnswer(raw) as { opcoes: Array<Record<string, unknown>> };
    expect(out.opcoes.map((o) => o.id)).toEqual(["A", "B", "C"]);
    expect(out.opcoes.map((o) => o.html)).toEqual([HTML("a"), HTML("b"), HTML("c")]);
    expect(out.opcoes[1]).toMatchObject({ referencia: "R2.1", eixo: "foto" });
  });

  it("bloco faltando: a opção fica sem HTML e as outras seguem", () => {
    const out = parseOpeningsAnswer(`${META}\n${block("A")}\n${block("C")}`) as { opcoes: Array<Record<string, unknown>> };
    expect(out.opcoes).toHaveLength(3);
    expect(out.opcoes[0].html).toBe(HTML("a"));
    expect(out.opcoes[1].html).toBeUndefined();
    expect(out.opcoes[2].html).toBe(HTML("c"));
  });

  it("sem id no JSON, o bloco vai pela ordem", () => {
    const out = parseOpeningsAnswer(`{"opcoes":[{"referencia":"R1"}]}\n${block("A")}`) as { opcoes: Array<Record<string, unknown>> };
    expect(out.opcoes[0].html).toBe(HTML("a"));
  });

  it("formato antigo (html dentro do JSON) continua lido", () => {
    const old = JSON.stringify({ opcoes: [{ id: "A", referencia: "R1", html: HTML("a") }] });
    expect(parseOpeningsAnswer(`Resposta:\n${old}`)).toEqual({ opcoes: [{ id: "A", referencia: "R1", html: HTML("a") }] });
  });

  it("banner: só JSON, tolerante", () => {
    expect(parseOpeningsAnswer('```json\n{"opcoes":[{"id":"A","banner":{"foto":"P1","cta":"Ver"},},]}\n```')).toEqual({
      opcoes: [{ id: "A", banner: { foto: "P1", cta: "Ver" } }],
    });
  });

  it("lixo vira objeto vazio", () => {
    expect(parseOpeningsAnswer("desculpe")).toEqual({});
    expect(parseOpeningsAnswer('{"opcoes":[{"id":"A","html":"<style>.a{color:"red"}</style>"}]}')).toEqual({});
  });
});

describe("logUnreadable", () => {
  afterEach(() => vi.restoreAllMocks());

  it("registra provedor, modelo, finishReason e as pontas da resposta, sem chave nem prompt", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const ai = { provider: "anthropic", modelId: "claude-haiku-5-5", model: { apiKey: "sk-ant-segredo" } };
    const text = `inicio-${"x".repeat(1000)}-fim`;
    logUnreadable("aberturas", ai, { text, finishReason: "length", usage: { outputTokens: 32000 } });
    expect(spy).toHaveBeenCalledTimes(1);
    const [label, info] = spy.mock.calls[0] as [string, Record<string, unknown>];
    expect(label).toBe("[aberturas] resposta ilegível");
    expect(info).toMatchObject({ provider: "anthropic", model: "claude-haiku-5-5", finishReason: "length", tamanho: text.length });
    expect(String(info.inicio)).toHaveLength(300);
    expect(String(info.fim)).toHaveLength(200);
    expect(String(info.fim).endsWith("-fim")).toBe(true);
    expect(JSON.stringify(spy.mock.calls)).not.toContain("sk-ant-segredo");
  });
});
