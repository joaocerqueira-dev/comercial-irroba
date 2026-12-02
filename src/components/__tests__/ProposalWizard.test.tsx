// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProposalWizard } from "@/components/studio/workflow/ProposalWizard";
import type { WorkflowView } from "@/components/studio/workflow/types";
import { planIds } from "@/lib/proposal/plan-draft";
import { checkStages } from "@/lib/proposal/stages";
import { buildIdentity } from "@/lib/proposal/identity";

const fetchMock = vi.fn();
const make = (over: Partial<WorkflowView> = {}): WorkflowView => {
  const v = { stage: "briefing" as const, briefing: null, identity: null, voice: null, references: null, plan: null, openings: null, ...over };
  return { planIds: planIds(v, []), planDraft: null, ...v, checks: checkStages({ ...v, history: [], firstProject: true }) };
};
const identity = buildIdentity(
  [{
    tipo: "home", url: "https://loja.com.br/", titulo: "L", fundos: [["#FFFFFF", 1], ["#112233", 1]], textos: [], fontes: ["Archivo"].map((f): [string, number] => [f, 1]),
    botoes: [], logo: "", menu: [], redes: [], tarja: "Até 6x sem juros", linhas: ["A bota que aguenta barro e balada"], links: [],
    imagens: [{ src: "https://cdn/a.jpg", alt: "", w: 900, h: 900 }],
  }],
  [{ tipo: "home", url: "https://loja.com.br/" }],
);
const mount = (v: WorkflowView) =>
  render(<ProposalWizard previewId="p1" storeName="Loja" sourceUrl="https://loja.com.br" hasTextAi={false} initial={v} />);
const sent = () => JSON.parse(fetchMock.mock.calls.at(-1)![1].body);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ProposalWizard", () => {
  const sse = (view: WorkflowView, warning?: string) => ({
    ok: true,
    body: new Response(`${warning ? `event: warning\ndata: ${JSON.stringify({ message: warning })}\n\n` : ""}event: done\ndata: ${JSON.stringify(view)}\n\n`).body,
  });

  it("proposta sem respostas pede só o que a pessoa sabe e prepara o resto sozinha, na ordem", async () => {
    mount(make());
    const start = screen.getByRole("button", { name: "Começar" }) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    expect(screen.queryByLabelText("Modelo de negócio")).toBeNull();
    fireEvent.change(screen.getByLabelText(/5 segundos/), { target: { value: "couro" } });
    fireEvent.change(screen.getByLabelText(/problema real/), { target: { value: "erra o número" } });
    const human = { sentirEm5s: "couro", problemaReal: "erra o número" };
    const done = make({ identity, briefing: { ...human, modeloNegocio: "varejo", coletado: { modeloNegocio: { valor: "varejo", evidencias: [{ trecho: "R$ 10", fonte: "u" }] } } } });
    fetchMock.mockImplementation(async (url: string, init: RequestInit) =>
      init.method === "PATCH" ? { ok: true, json: async () => make({ briefing: human }) } : sse(done, url.endsWith("references") ? "Sem busca na web" : undefined),
    );
    fireEvent.click(start);
    expect(((await screen.findByLabelText("Modelo de negócio")) as HTMLTextAreaElement).value).toBe("varejo");
    expect(fetchMock.mock.calls.map((c) => String(c[0]).split("/workflow")[1])).toEqual(["", "/identity", "/references"]);
    expect(screen.getByText(/De onde a IA tirou/)).toBeTruthy();
    expect(screen.getByText("Sem busca na web")).toBeTruthy();
  });

  it("captura que falha deixa tentar de novo ou preencher à mão", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "Loja fora do ar" }) });
    mount(make({ briefing: { sentirEm5s: "x", problemaReal: "y" } }));
    expect((await screen.findByRole("alert")).textContent).toBe("Loja fora do ar");
    fireEvent.click(screen.getByRole("button", { name: "Preencher à mão" }));
    expect(screen.getByLabelText("Modelo de negócio")).toBeTruthy();
  });

  it("referências: escolhe esqueleto e ideia", async () => {
    const references = {
      candidatas: [],
      referencias: [{ nome: "Farm", url: "https://farmrio.com.br/", origem: "informada" as const, achada_em: "link", capturas: [], blocos: [], mecanismos: ["lema"], ideias: ["foto inteira"] }],
    };
    mount(make({ stage: "referencias", identity, references }));
    fireEvent.click(screen.getByLabelText("foto inteira"));
    fireEvent.click(screen.getByLabelText("Usar R1 como esqueleto"));
    fetchMock.mockResolvedValue({ ok: true, json: async () => make({ stage: "plano", identity, references }) });
    fireEvent.click(screen.getByRole("button", { name: "Aprovar e continuar" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sent()).toMatchObject({ approve: "referencias", escolha: { esqueleto: "R1", itens: ["R1.v1"] } });
  });

  it("etapas não alcançadas ficam travadas e a pendência do servidor aparece", async () => {
    mount(make({ identity }));
    expect((screen.getByRole("button", { name: /Identidade e voz/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Público"), { target: { value: "mulheres" } });
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "A etapa ainda tem pendências.", ...make({ identity, briefing: { publico: "mulheres" } }) }) });
    fireEvent.click(screen.getByRole("button", { name: "Aprovar e continuar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("pendências");
    expect(sent()).toMatchObject({ approve: "briefing", briefing: { publico: "mulheres" } });
    expect((screen.getByLabelText("Público") as HTMLTextAreaElement).value).toBe("mulheres");
  });

  it("aprovado, abre a etapa seguinte", async () => {
    mount(make({ identity }));
    fetchMock.mockResolvedValue({ ok: true, json: async () => make({ stage: "identidade", briefing: { publico: "x" } }) });
    fireEvent.click(screen.getByRole("button", { name: "Aprovar e continuar" }));
    expect(await screen.findByRole("button", { name: /Capturar a identidade/ })).toBeTruthy();
  });

  it("identidade: usa frase da loja, inclui frase manual só com fonte e classifica foto", async () => {
    mount(make({ stage: "identidade", identity, voice: { frases: [] } }));
    fireEvent.click(screen.getByRole("button", { name: /Usar frase: A bota/ }));
    fireEvent.change(screen.getByLabelText(/Frases, uma por linha/), { target: { value: "oi amiga\noi amiga\ntudo bom" } });
    fireEvent.click(screen.getByRole("button", { name: "Incluir frases" }));
    expect(screen.getByRole("alert").textContent).toContain("de onde");
    fireEvent.change(screen.getByLabelText("De onde vieram"), { target: { value: "Instagram 30/11" } });
    fireEvent.click(screen.getByRole("button", { name: "Incluir frases" }));
    fireEvent.change(screen.getByLabelText("Classe da foto 1"), { target: { value: "B" } });
    expect(screen.getByText(/3 de 30 frases/)).toBeTruthy();
    fetchMock.mockResolvedValue({ ok: true, json: async () => make({ stage: "identidade", identity }) });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sent()).toMatchObject({
      identity: { fotos: [{ url: "https://cdn/a.jpg", classe: "B" }] },
      voice: { frases: [{ id: 1, origem: "site" }, { id: 2, frase: "oi amiga", origem: "manual" }, { id: 3, frase: "tudo bom" }] },
    });
  });

  it("plano: edita blocos por ids, salva o rascunho e o pedido do briefing vira opção de autorização", async () => {
    const draft = {
      ideia_central: "mede antes de vender", evidencia_ideia: [], o_que_do_esqueleto: "", autorizado_mais_blocos: "",
      tema: { fundo: "", texto: "", primaria: "", secundaria: "", botao: "", fonteTitulo: "", fonteTexto: "", motivoFonte: "" },
      blocos: [
        { id: "a", tipo: "banner", mecanismo: "", parecido_com: "", forma: "", duvida: "", evidencia: "", referencia: "", titulo: "", origem_titulo: "sem-titulo", so_desta_loja: "", pede_autorizacao: "" },
        { id: "b", tipo: "html", mecanismo: "condicoes", parecido_com: "", forma: "", duvida: "", evidencia: "", referencia: "", titulo: "", origem_titulo: "", so_desta_loja: "", pede_autorizacao: "" },
      ],
    };
    mount(make({ stage: "plano", identity, briefing: { pedidos: ["quero as parcelas"] }, planDraft: draft }));
    fireEvent.click(screen.getAllByRole("button", { name: "Subir bloco" })[1]);
    const auth = screen.getAllByLabelText(/Pedido do cliente que autoriza/)[0] as HTMLSelectElement;
    fireEvent.change(auth, { target: { value: "pedidos.1" } });
    fireEvent.click(screen.getByLabelText(/#FFFFFF/, { selector: "[name=cor-fundo]" }));
    fetchMock.mockResolvedValue({ ok: true, json: async () => make({ stage: "plano", identity }) });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sent().plano.blocos.map((b: { id: string }) => b.id)).toEqual(["b", "a"]);
    expect(sent().plano).toMatchObject({ tema: { fundo: "C1" }, blocos: [{ pede_autorizacao: "pedidos.1" }, { pede_autorizacao: "" }] });
  });

  it("aberturas: mostra as capturas e aprova a escolhida", async () => {
    const opt = (id: "A" | "B" | "C") => ({
      id, tipo: "html" as const, referencia: `R${id === "A" ? 1 : 2}`, eixo: "composicao" as const, composicao: `composição ${id}`, titulo: "Bota", origem_titulo: "voz:1",
      html: "<p>x</p>", prefix: "lo", capturas: [`/api/captures/up-p1-ab-x-${id}-1440.jpg`, `/api/captures/up-p1-ab-x-${id}-390.jpg`], avisos: id === "C" ? ["1 imagem(ns) de fora da loja removida(s)"] : [],
    });
    const plan = { blocos: [{ id: "abertura", tipo: "html" }], evidencia_ideia: [] };
    const openings = { planHash: "h", geradasEm: "2026-12-02", opcoes: [opt("A"), opt("B"), opt("C")] };
    mount(make({ stage: "aberturas", identity, plan, openings }));
    expect(screen.getByAltText("Abertura B no celular").getAttribute("src")).toBe("/api/captures/up-p1-ab-x-B-390.jpg?w=320");
    expect(screen.getByText(/fora da loja removida/)).toBeTruthy();
    const approve = screen.getByRole("button", { name: "Aprovar abertura" }) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Abertura B"));
    fetchMock.mockResolvedValue({ ok: true, json: async () => make({ stage: "home", identity, plan, openings: { ...openings, escolhida: "B" } }) });
    fireEvent.click(approve);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(sent()).toEqual({ abertura: "B", approve: "aberturas" });
  });

  it("home: avisa que substitui as edições do editor antes de montar e aprova", async () => {
    const plan = { blocos: [{ id: "abertura", tipo: "html" }], evidencia_ideia: [] };
    const home = {
      secoes: [{ id: "proposta-abertura", blockId: "abertura", kind: "html" as const, abertura: true, recurso: "Conteúdo HTML 100%", titulo: "Bota" }],
      montada: false,
      slug: "loja-x",
    };
    const view = { ...make({ stage: "home", identity, plan }), home };
    render(<ProposalWizard previewId="p1" storeName="Loja" sourceUrl="https://loja.com.br" hasTextAi initial={view} />);
    expect(screen.getByRole("note").textContent).toMatch(/edições feitas no editor .* serão substituídas/);
    expect(screen.getByText("Conteúdo HTML 100%")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Aprovar home" }) as HTMLButtonElement).disabled).toBe(true);
    const confirm = vi.fn<(message: string) => boolean>(() => false);
    vi.stubGlobal("confirm", confirm);
    fireEvent.click(screen.getByRole("button", { name: "Montar a home" }));
    expect(confirm.mock.calls[0][0]).toMatch(/serão substituídas/);
    expect(fetchMock).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    const built = { ...view, home: { ...home, montada: true } };
    fetchMock.mockResolvedValue(sse(built));
    fireEvent.click(screen.getByRole("button", { name: "Montar a home" }));
    expect((await screen.findByRole("link", { name: /Ver a prévia/ })).getAttribute("href")).toBe("/render/loja-x");
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/previews/p1/workflow/home");
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ...built, stage: "conferencia" }) });
    fireEvent.click(screen.getByRole("button", { name: "Aprovar home" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(sent()).toEqual({ approve: "home" });
  });

  it("conferência: folhas lado a lado, semelhança com contestação e aprovação", async () => {
    const plan = { blocos: [{ id: "abertura", tipo: "html" }], evidencia_ideia: [] };
    const home = {
      secoes: [{ id: "proposta-abertura", blockId: "abertura", kind: "html" as const, abertura: true, recurso: "Conteúdo HTML 100%", titulo: "Bota" }],
      montada: true,
      slug: "loja-x",
    };
    const review = {
      homeStamp: "a:b", homeHash: "h", geradaEm: "2026-12-02T00:00:00Z", visual: true,
      capturas: {
        home: ["/api/captures/up-p1-cf-x-home-1440.jpg", "/api/captures/up-p1-cf-x-home-390.jpg"],
        anteriores: [{ id: "H1" as const, data: "2026-12-01T00:00:00Z", captura: "/api/captures/up-p1-cf-x-H1-1440.jpg" }],
        referencias: [{ id: "R1", captura: "/api/captures/up-p1-ref-1440.jpg" }],
      },
      pareceCom: [{ id: "H1" as const, em: "mesma abertura" }], referencias: [],
      logoTrocado: [{ secao: "proposta-abertura", passa: false, porque: "serve para qualquer loja" }], textosSemLogo: [],
      maisFraco: { secao: "proposta-abertura", porque: "genérico", sugestao: "usar a régua" }, avisos: [],
    };
    const view = { ...make({ stage: "conferencia", identity, plan }), home, review };
    render(<ProposalWizard previewId="p1" storeName="Loja" sourceUrl="https://loja.com.br" hasTextAi initial={view} />);
    expect(screen.getByRole("button", { name: "Conferir de novo" })).toBeTruthy();
    const sheet = screen.getByRole("region", { name: "Parece da mesma família?" });
    expect(sheet.textContent).toMatch(/Esta proposta.*H1 · 01\/12\/2026/);
    expect(screen.getByRole("region", { name: "Ao lado das referências" })).toBeTruthy();
    expect(screen.getByText(/H1: mesma abertura/)).toBeTruthy();
    expect(screen.getByText("Bloco mais fraco: Bota (Conteúdo HTML 100%)")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/semelhança não vale/), { target: { value: "a abertura é outra" } });
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ ...view, stage: "entrega" }) });
    fireEvent.click(screen.getByRole("button", { name: "Aprovar conferência" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sent()).toEqual({ revisao: { nota: "", contestacao: "a abertura é outra" }, approve: "conferencia" });
  });

  it("entrega: selo de concluída, resumo em .md, veredito com sugestão e remover", async () => {
    const summary = {
      homeStamp: "a:b", geradoEm: "2026-12-02T12:00:00Z",
      estrutura: [{ secao: "proposta-abertura", recurso: "Conteúdo HTML 100%", titulo: "Bota" }],
      paleta: [{ id: "C1", hex: "#FFFFFF", papel: "Fundo" }], fonte: { titulo: "Archivo", motivo: "logo grotesco" },
      menu: { ordem: ["Botas"], criar: [] }, promessas: [], naoVerificado: ["Nada foi testado dentro do painel Lime."],
      promptsImagem: {
        estilo: "Fotografia. Sem texto, sem logotipos inventados, sem marca d'água.",
        imagens: [{ n: 1, secao: "proposta-abertura", bloco: "Bota", arquivo: "01-abertura.jpg", orientacao: "horizontal" as const, proporcao: "3:2" as const, largura: 1800, altura: 1200, cena: "Bota.", cantoLivre: "Topo livre." }],
      },
      vereditos: [{ id: "tv1", kind: "aprovado" as const, principle: "Régua real como interface", reason: "gostei", em: "2026-12-02" }],
      concluidaEm: "2026-12-02T15:00:00Z",
    };
    const view = { ...make({ stage: "entrega", identity }), summary, concluida: true };
    render(<ProposalWizard previewId="p1" storeName="Loja" sourceUrl="https://loja.com.br" hasTextAi initial={view} />);
    expect(screen.getByText(/Concluída em 02\/12/)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Resumo da entrega" }).textContent).toContain("Nada foi testado dentro do painel Lime.");
    expect(screen.getByText(/01-abertura\.jpg/)).toBeTruthy();

    const created: Blob[] = [];
    const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
    URL.createObjectURL = vi.fn((b: Blob) => (created.push(b), "blob:x"));
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("Prompts das imagens (ChatGPT) - Loja.md");
    });
    fireEvent.click(screen.getByRole("button", { name: "Baixar prompts (.md)" }));
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
    expect(created[0].type).toMatch(/text\/markdown/);
    const md = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(created[0]);
    });
    expect(md).toContain("## 01 · Bota — `01-abertura.jpg`");
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x"));
    Object.assign(URL, { createObjectURL: original.create, revokeObjectURL: original.revoke });

    fireEvent.change(screen.getByLabelText(/Motivo, com as suas palavras/), { target: { value: "achei genérico" } });
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ principle: "Blocos de biblioteca sem identidade" }) });
    fireEvent.click(screen.getByRole("button", { name: /Sugerir/ }));
    await waitFor(() => expect((screen.getByLabelText(/Princípio/) as HTMLTextAreaElement).value).toBe("Blocos de biblioteca sem identidade"));
    expect(String(fetchMock.mock.calls[0][0])).toBe("/api/previews/p1/workflow/verdict");
    fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "reprovado" } });
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => view });
    fireEvent.click(screen.getByRole("button", { name: "Registrar veredito" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(sent()).toEqual({ veredito: { kind: "reprovado", principle: "Blocos de biblioteca sem identidade", reason: "achei genérico" } });

    vi.stubGlobal("confirm", vi.fn(() => true));
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => view });
    fireEvent.click(screen.getByRole("button", { name: /Remover veredito: Régua real/ }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(sent()).toEqual({ removerVeredito: "tv1" });
  });

  it("todo campo tem rótulo", () => {
    for (const v of [make(), make({ identity }), make({ stage: "referencias", identity }), make({ stage: "identidade", identity, voice: { frases: [] } })]) {
      const { container, unmount } = mount(v);
      for (const el of container.querySelectorAll("input, select, textarea")) {
        expect(el.getAttribute("aria-label") || (el as HTMLInputElement).labels?.length, el.outerHTML).toBeTruthy();
      }
      unmount();
    }
  });
});
