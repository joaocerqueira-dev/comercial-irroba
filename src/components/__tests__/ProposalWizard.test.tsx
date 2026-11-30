// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProposalWizard } from "@/components/studio/workflow/ProposalWizard";
import type { WorkflowView } from "@/components/studio/workflow/types";
import { checkStages } from "@/lib/proposal/stages";
import { buildIdentity } from "@/lib/proposal/identity";

const fetchMock = vi.fn();
const make = (over: Partial<WorkflowView> = {}): WorkflowView => {
  const v = { stage: "briefing" as const, briefing: null, identity: null, voice: null, ...over };
  return { ...v, checks: checkStages(v) };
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
  it("etapas não alcançadas ficam travadas e a pendência do servidor aparece", async () => {
    mount(make());
    expect((screen.getByRole("button", { name: /Identidade e voz/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Público"), { target: { value: "mulheres" } });
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "A etapa ainda tem pendências.", ...make({ briefing: { publico: "mulheres" } }) }) });
    fireEvent.click(screen.getByRole("button", { name: "Aprovar e continuar" }));
    expect((await screen.findByRole("alert")).textContent).toContain("pendências");
    expect(sent()).toMatchObject({ approve: "briefing", briefing: { publico: "mulheres" } });
    expect((screen.getByLabelText("Público") as HTMLTextAreaElement).value).toBe("mulheres");
  });

  it("aprovado, abre a etapa seguinte", async () => {
    mount(make());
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

  it("todo campo tem rótulo", () => {
    for (const v of [make(), make({ stage: "identidade", identity, voice: { frases: [] } })]) {
      const { container, unmount } = mount(v);
      for (const el of container.querySelectorAll("input, select, textarea")) {
        expect(el.getAttribute("aria-label") || (el as HTMLInputElement).labels?.length, el.outerHTML).toBeTruthy();
      }
      unmount();
    }
  });
});
