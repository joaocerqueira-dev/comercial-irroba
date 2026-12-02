import { describe, expect, it } from "vitest";
import { buildIdentity, carryOver, collectPhraseCandidates, findPromises, inventedPhrases, type RawPage } from "@/lib/proposal/identity";
import { advance, checkBriefing, checkIdentity, checkStages, settle } from "@/lib/proposal/stages";
import type { Briefing, Identity, Voice } from "@/lib/proposal/schemas";
import { parseAnalysis } from "@/lib/ai/identity-analyst";
import { parseAdmired } from "@/lib/proposal/references";
import { pickPages, sameStoreUrl } from "@/lib/scraper/identity-extractor";

const page = (over: Partial<RawPage> = {}): RawPage => ({
  tipo: "home", url: "https://loja.com.br/", titulo: "Loja", fundos: [["#FFFFFF", 900], ["#112233", 100]], textos: [["#111111", 9]],
  fontes: [["Archivo", 5]], botoes: [{ bg: "#112233", color: "#FFFFFF" }], logo: "https://cdn/logo.png", menu: ["Botas de couro"],
  redes: [], tarja: "", linhas: [], imagens: [], links: [], ...over,
});
const briefing: Briefing = {
  modeloNegocio: "varejo", publico: "mulheres", sentirEm5s: "couro de verdade", naoPodeMudar: "logo", direcaoCor: "manter",
  imagens: "atuais", versoes: "uma", problemaReal: "erra o número",
};
const identity = (over: Partial<Identity> = {}): Identity => ({ ...buildIdentity([page()], []), ...over });
const voice = (n: number): Voice => ({ frases: Array.from({ length: n }, (_, i) => ({ id: i + 1, frase: `frase real ${i}`, fonte: "Instagram 30/11", origem: "manual" as const })) });

describe("frases candidatas", () => {
  it("são literais, com fonte, sem interface, preço, menu ou repetição; institucional vem antes", () => {
    const c = collectPhraseCandidates([
      page({ linhas: ["Botas de couro", "Adicionar ao carrinho agora", "R$ 199,90 no Pix", "A bota que aguenta barro e balada", "A BOTA QUE AGUENTA BARRO E BALADA", "curta"] }),
      page({ tipo: "institucional", url: "https://loja.com.br/sobre", linhas: ["Começamos na garagem do vô Zé em 1987"] }),
    ]);
    expect(c).toEqual([
      { frase: "Começamos na garagem do vô Zé em 1987", fonte: "https://loja.com.br/sobre" },
      { frase: "A bota que aguenta barro e balada", fonte: "https://loja.com.br/" },
    ]);
  });
});

describe("promessas", () => {
  const ficha = (linhas: string[]) => page({ tipo: "produto", url: "https://loja.com.br/p", linhas });
  const of = (tipo: string, pages: RawPage[]) => findPromises(pages).find((p) => p.tipo === tipo);
  it("mesmo valor em dois lugares confere", () => {
    expect(of("frete", [page({ tarja: "Frete grátis acima de R$ 299,00" }), ficha(["Frete grátis em compras de R$299"])])).toMatchObject({ situacao: "conferida" });
  });
  it("valores diferentes são conflito; um lugar só fica marcado", () => {
    const pages = [page({ tarja: "Até 10x sem juros\n5% OFF no Pix" }), ficha(["em até 6x de R$ 20,00 sem juros"])];
    expect(of("parcelas", pages)?.situacao).toBe("conflito");
    expect(of("pix", pages)).toMatchObject({ situacao: "uma-fonte", ocorrencias: [{ valor: "5% no Pix" }] });
  });
  it("título 'Frete grátis' ao lado da condição não é conflito; em outra página, é", () => {
    const home = page({ linhas: ["Frete grátis", "Frete grátis acima de R$ 299"] });
    expect(of("frete", [home])?.ocorrencias).toHaveLength(1);
    expect(of("frete", [home, ficha(["Frete grátis"])])?.situacao).toBe("conflito");
  });
  it("fonte de ícone não é fonte da loja", () => {
    expect(buildIdentity([page({ fontes: [["Material Icons", 9], ["Roboto", 1]] })], []).fontes).toEqual(["Roboto"]);
  });
  it("cupom só com código em maiúsculas; 'cupom de desconto' não conta", () => {
    expect(of("cupom", [page({ tarja: "Use o cupom BEMVINDA10" })])?.ocorrencias[0].valor).toBe("BEMVINDA10");
    expect(of("cupom", [page({ tarja: "CUPOM: AMIGA" })])?.ocorrencias[0].valor).toBe("AMIGA");
    expect(of("cupom", [page({ tarja: "CUPOM DESCONTO" })])).toBeUndefined();
    expect(of("cupom", [page({ tarja: "Cupom de desconto no carrinho" })])).toBeUndefined();
  });
});

describe("travas", () => {
  it("briefing exige as respostas; ajuste de cor exige o detalhe", () => {
    expect(checkBriefing(null).erros).toHaveLength(8);
    expect(checkBriefing(briefing).erros).toEqual([]);
    expect(checkBriefing({ ...briefing, direcaoCor: "ajuste" }).erros).toHaveLength(1);
    expect(checkBriefing({ ...briefing, suposicoes: ["publico"] }).avisos).toHaveLength(1);
  });
  it("identidade exige captura, 30 frases com fonte, sem repetição, e conflito decidido", () => {
    const check = (i: Identity | null, v: Voice | null, b: Briefing = briefing) => checkIdentity({ briefing: b, identity: i, voice: v }).erros;
    expect(check(null, null)).toHaveLength(1);
    expect(check(identity(), voice(29)).join()).toContain("mínimo é 30");
    expect(check(identity(), voice(30))).toEqual([]);
    const rep = voice(31);
    rep.frases[30].frase = "FRASE REAL 0";
    expect(check(identity(), rep)).toEqual(["voz tem frase repetida"]);
    const p = { tipo: "frete" as const, ocorrencias: [], situacao: "conflito" as const };
    expect(check(identity({ promessas: [p] }), voice(30))).toHaveLength(1);
    expect(check(identity({ promessas: [{ ...p, decisao: "acima de 299" }] }), voice(30))).toEqual([]);
    expect(check(identity(), voice(30), { ...briefing, podeUsarRedes: false })).toHaveLength(1);
  });
  it("aprovar avança uma etapa; quebrar uma trava volta para ela", () => {
    expect(advance("briefing", "briefing")).toBe("identidade");
    expect(advance("plano", "briefing")).toBe("plano");
    const ok = checkStages({ briefing, identity: identity(), voice: voice(30), references: null, plan: null, openings: null, history: [], firstProject: true });
    expect(settle("referencias", ok)).toBe("referencias");
    expect(settle("referencias", checkStages({ briefing, identity: identity(), voice: voice(3), references: null, plan: null, openings: null, history: [], firstProject: true }))).toBe("identidade");
    expect(settle("referencias", checkStages({ briefing: null, identity: identity(), voice: voice(3), references: null, plan: null, openings: null, history: [], firstProject: true }))).toBe("briefing");
  });
});

describe("voz não pode ser inventada", () => {
  const i = { frasesCandidatas: [{ frase: "real", fonte: "u" }] };
  it("frase do site precisa existir com a mesma fonte; manual passa", () => {
    const frases = [
      { id: 1, frase: "real", fonte: "u", origem: "site" as const },
      { id: 2, frase: "inventada", fonte: "u", origem: "site" as const },
      { id: 3, frase: "real", fonte: "outra" },
      { id: 4, frase: "do insta", fonte: "Instagram", origem: "manual" as const },
    ];
    expect(inventedPhrases({ frases }, i)).toEqual(["inventada", "real"]);
    expect(inventedPhrases({ frases: frases.slice(0, 1) }, null)).toEqual(["real"]);
  });
  it("a resposta da IA vira números: texto próprio e índice inexistente são descartados", () => {
    const r = parseAnalysis(
      JSON.stringify({ frases: [2, 2, 99, 0, -1], comoChamaCliente: "princesa", palavrasQueNuncaUsa: ["luxo", "couro"], desenhoMarca: "x", fotos: [{ n: 1, classe: "A" }, { n: 9, classe: "B" }] }),
      [{ frase: "Oi amiga do couro", fonte: "u" }, { frase: "Bota boa", fonte: "v" }],
      [{ url: "f1" }],
    );
    expect(r.frases).toEqual([{ frase: "Bota boa", fonte: "v" }]);
    expect(r.comoChamaCliente).toBe("");
    expect(r.palavrasQueNuncaUsa).toEqual(["luxo"]);
    expect(r.fotos).toEqual([{ url: "f1", classe: "A", motivo: "" }]);
  });
});

describe("nova captura", () => {
  it("mantém classe de foto e decisão; decisão cai se o valor mudou", () => {
    const pages = (parc: string) => [page({ tarja: `Até ${parc}x sem juros`, imagens: [{ src: "https://cdn/a.jpg", alt: "", w: 800, h: 800 }] })];
    const prev = buildIdentity(pages("6"), []);
    prev.fotos[0].classe = "A";
    prev.promessas[0].decisao = "6x";
    prev.desenhoMarca = "script";
    expect(carryOver(prev, buildIdentity(pages("6"), []))).toMatchObject({ desenhoMarca: "script", fotos: [{ classe: "A" }], promessas: [{ decisao: "6x" }] });
    expect(carryOver(prev, buildIdentity(pages("10"), [])).promessas[0].decisao).toBeUndefined();
  });
});

describe("páginas a abrir", () => {
  it("só da mesma loja, sem login, carrinho, âncora, arquivo ou outro protocolo", () => {
    const base = "https://www.loja.com.br/";
    expect(sameStoreUrl("/sobre#x", base)).toBe("https://www.loja.com.br/sobre");
    expect(sameStoreUrl("https://loja.com.br/p", base)).toBe("https://loja.com.br/p");
    for (const bad of ["#x", "javascript:alert(1)", "https://evil.com/p", "http://127.0.0.1/p", "/carrinho", "/minha/login", "/a.pdf", "mailto:a@b.c", "/", "https://u:p@loja.com.br/p", undefined])
      expect(sameStoreUrl(bad, base)).toBeNull();
  });
  it("limita por tipo e não repete", () => {
    const l = (t: string, h: string) => ({ t, h });
    const r = pickPages(
      { url: "https://loja.com.br/", links: [l("Sobre nós", "/sobre"), l("Trocas", "/trocas"), l("Entrega", "/entrega"), l("FAQ", "/faq"), l("Botas", "/botas")] },
      { categorias: ["#cat", "/botas", "/saias"], produtos: ["/p1", "/p1", "/p2", "/p3"] },
    );
    expect(r.map((x) => x.url.replace("https://loja.com.br", ""))).toEqual(["/sobre", "/trocas", "/entrega", "/botas", "/p1", "/p2"]);
  });
});

describe("lojas admiradas", () => {
  it("separa links de nomes e descarta rede social, marketplace e a própria loja", () => {
    const r = parseAdmired("Farm, https://www.animale.com.br/nova; animale.com.br e shopee.com.br/x instagram.com/y www.loja.com.br", "https://loja.com.br");
    expect(r.urls).toEqual(["https://www.animale.com.br/nova"]);
    expect(r.names).toContain("Farm");
    expect(parseAdmired("nenhuma", "https://loja.com.br")).toEqual({ urls: [], names: "nenhuma" });
  });
});
