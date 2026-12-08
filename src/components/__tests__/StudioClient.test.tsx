// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import StudioClient from "@/components/StudioClient";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { makeSampleExtracted } from "@/lib/__tests__/fixtures";
import type { StoreBlueprint } from "@/lib/types/blueprint";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));

const fetchMock = vi.fn();

beforeEach(() => {
  // jsdom não tem ResizeObserver (StoreCompareView) nem scrollTo em elementos
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  Element.prototype.scrollTo = () => {};
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderStudio() {
  return render(
    <StudioClient
      id="p1"
      slug="loja"
      sourceUrl="https://loja.example.com"
      detectedPlatform="Nuvemshop"
      aiStatus={{ text: true, image: "google" }}
      generationMode="heuristic"
      initialWhatsapp="5511999999999"
      screenshotPath={null}
      fullScreenshotPath={null}
      initialBlueprint={buildHeuristicBlueprint(makeSampleExtracted())}
    />
  );
}

async function click(el: Element) {
  await act(async () => {
    fireEvent.click(el);
  });
}

async function saveAndGetBlueprint(): Promise<StoreBlueprint> {
  await click(screen.getByRole("button", { name: /^(Salvar|Salvo!)$/ }));
  const patch = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
  expect(patch?.[0]).toBe("/api/previews/p1");
  return JSON.parse(patch![1].body).blueprint as StoreBlueprint;
}

describe("StudioClient (fumaça)", () => {
  it("painel lateral leva a seção HTML para a aba Editor HTML", async () => {
    renderStudio();
    await click(screen.getByRole("tab", { name: /Editor HTML/ }));
    await click(screen.getByRole("button", { name: "Nova seção HTML" }));
    const select = screen.getByLabelText("Bloco") as HTMLSelectElement;
    const createdId = select.value;
    await act(async () => {
      fireEvent.change(select, { target: { value: "editorialGallery" } });
    });

    // No Tema, a seção recém-criada está selecionada e o painel só tem o atalho
    await click(screen.getByRole("tab", { name: /Tema/ }));
    expect(screen.queryByLabelText("Código HTML")).toBeNull();
    await click(screen.getByRole("button", { name: "Abrir no Editor HTML" }));
    expect((screen.getByLabelText("Bloco") as HTMLSelectElement).value).toBe(createdId);
  });

  it("aba Editor HTML: cria seção, edita o código e salva", async () => {
    renderStudio();
    await click(screen.getByRole("tab", { name: /Editor HTML/ }));
    expect(screen.getByRole("region", { name: "Chat com a IA" })).toBeTruthy();
    expect(screen.getByTitle("Prévia do bloco HTML")).toBeTruthy();

    await click(screen.getByRole("button", { name: "Nova seção HTML" }));
    const code = screen.getByLabelText("HTML, CSS e JS");
    await act(async () => {
      fireEvent.change(code, { target: { value: "<p>Editado na aba</p>" } });
    });
    const saved = await saveAndGetBlueprint();
    const htmls = (saved.sections.customSections ?? []).filter((cs) => cs.kind === "html");
    const created = htmls[htmls.length - 1];
    expect(created.kind === "html" && created.html).toBe("<p>Editado na aba</p>");
    // As seções HTML que já existiam não mudam
    expect(htmls.slice(0, -1).every((cs) => cs.kind === "html" && cs.html !== "<p>Editado na aba</p>")).toBe(true);
  });

  it("troca entre as abas do editor e do estúdio", async () => {
    renderStudio();
    expect(screen.getByLabelText("Nome da Loja")).toBeTruthy();

    await click(screen.getByRole("tab", { name: /Cores\/Botões/ }));
    expect(screen.getByText("Botão Comprar & Cards")).toBeTruthy();

    await click(screen.getByRole("tab", { name: /Banners/ }));
    expect(screen.getByText("Slides do Banner Principal")).toBeTruthy();
    expect(screen.getByText("Tarja de Benefícios")).toBeTruthy();

    await click(screen.getByRole("tab", { name: /Seções/ }));
    expect(screen.getByText("Seções da Página Inicial")).toBeTruthy();

    // Comparar e Exportar ficam no menu "Mais"; Tema volta à prévia
    await click(screen.getByRole("button", { name: "Comparar com a loja original" }));
    expect(screen.getByRole("button", { name: "Comparar com a loja original" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("tab", { name: "Tema" }).getAttribute("aria-selected")).toBe("false");
    await click(screen.getByRole("tab", { name: "Tema" }));
    expect(screen.getByTitle("Preview Irroba LIME")).toBeTruthy();
  });

  it("edita um campo, marca alterações não salvas e envia no save", async () => {
    renderStudio();
    expect(screen.queryByText("Alterações não salvas")).toBeNull();

    await act(async () => {
      fireEvent.change(screen.getByLabelText("Nome da Loja"), { target: { value: "Loja Nova" } });
    });
    expect(screen.getByText("Alterações não salvas")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Loja Nova");

    const saved = await saveAndGetBlueprint();
    expect(saved.brand.name).toBe("Loja Nova");
    expect(screen.queryByText("Alterações não salvas")).toBeNull();
  });

  it("desfazer a edição à mão volta a ficar sem alterações pendentes", async () => {
    renderStudio();
    const input = screen.getByLabelText("Nome da Loja") as HTMLInputElement;
    const original = input.value;
    await act(async () => {
      fireEvent.change(input, { target: { value: "Outra" } });
    });
    expect(screen.getByText("Alterações não salvas")).toBeTruthy();
    await act(async () => {
      fireEvent.change(input, { target: { value: original } });
    });
    expect(screen.queryByText("Alterações não salvas")).toBeNull();
  });

  it("adiciona categoria pelo painel Cabeçalho (Links das categorias) e salva", async () => {
    renderStudio();
    await click(screen.getByRole("tab", { name: /Seções/ }));
    await click(screen.getByRole("button", { name: /Links das categorias/ }));
    expect(screen.getByRole("dialog", { name: "Cabeçalho" })).toBeTruthy();
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Nova categoria do menu"), { target: { value: "  Sandálias " } });
    });
    await click(screen.getByRole("button", { name: "Adicionar categoria" }));
    expect((screen.getByLabelText("Nova categoria do menu") as HTMLInputElement).value).toBe("");

    const saved = await saveAndGetBlueprint();
    const added = saved.sections.categories.at(-1)!;
    expect(added.label).toBe("Sandálias");
    expect(added.href).toMatch(/^#cat-/);
  });
});

describe("StudioClient: barra, painel Cabeçalho e Configurações (Tema LIME)", () => {
  it("barra no modelo Irroba: sem Restaurar/Ajuda/Código; viewports e página só no modo Tema", async () => {
    renderStudio();
    for (const name of ["Voltar", "Salvar", "Compartilhar"]) {
      expect(screen.getAllByRole("button", { name }).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByRole("link", { name: /Ver prévia/ }).length).toBeGreaterThan(0);
    const bar = within(document.querySelector("header")!);
    expect(bar.queryByRole("button", { name: /Restaurar|Ajuda|Código|Layout de Preços|LIME/ })).toBeNull();
    expect(bar.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Tema", "Configurações", "Editor HTML"]);
    for (const name of ["Desktop", "Tablet", "Mobile"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    await click(screen.getByRole("button", { name: "Tablet" }));
    expect(screen.getByRole("button", { name: "Tablet" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText("Página")).toBeTruthy();

    await click(screen.getByRole("tab", { name: "Configurações" }));
    expect(screen.queryByRole("button", { name: "Desktop" })).toBeNull();
    expect(screen.queryByLabelText("Página")).toBeNull();
    expect(screen.getByRole("button", { name: "Paleta de cores" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("o seletor de página avisa a prévia (irb-studio:set-page) e o painel edita otherPages", async () => {
    renderStudio();
    const iframe = screen.getByTitle("Preview Irroba LIME") as HTMLIFrameElement;
    const spy = vi.spyOn(iframe.contentWindow!, "postMessage");
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Página"), { target: { value: "product" } });
    });
    expect(spy).toHaveBeenCalledWith({ type: "irb-studio:set-page", page: "product" }, "*");

    await click(screen.getByRole("tab", { name: /Seções/ }));
    await click(screen.getByRole("button", { name: /^Cabeçalho/ }));
    const panel = screen.getByRole("dialog", { name: "Cabeçalho" });
    expect(panel.textContent).toContain("Estilos do cabeçalho: demais páginas");
    expect(panel.textContent).toContain("Clique em Salvar para salvar as alterações");

    await click(screen.getByRole("button", { name: "Aparência padrão do menu" }));
    const bg = screen.getByLabelText("Cor de fundo") as HTMLInputElement;
    const before = bg.value;
    await act(async () => {
      fireEvent.change(bg, { target: { value: "#123456" } });
    });
    // "desfazer" aparece no campo alterado e volta ao valor salvo
    await click(screen.getByRole("button", { name: "Desfazer Cor de fundo" }));
    expect((screen.getByLabelText("Cor de fundo") as HTMLInputElement).value).toBe(before);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Cor de fundo"), { target: { value: "#123456" } });
    });

    const saved = await saveAndGetBlueprint();
    expect(saved.visualOverrides.header.otherPages.menu.background).toBe("#123456");
    expect(saved.visualOverrides.header.home.menu.background).not.toBe("#123456");
  });

  it("o painel flutuante fecha com Esc e se move pelo teclado", async () => {
    renderStudio();
    await click(screen.getByRole("tab", { name: /Seções/ }));
    await click(screen.getByRole("button", { name: /Tarja informativa/ }));
    const panel = screen.getByRole("dialog", { name: "Tarja informativa" });
    const handle = screen.getByRole("button", { name: /Mover painel/ });
    const left = panel.style.left;
    await act(async () => {
      fireEvent.keyDown(handle, { key: "ArrowLeft" });
    });
    expect(panel.style.left).not.toBe(left);
    await act(async () => {
      fireEvent.keyDown(handle, { key: "Escape" });
    });
    expect(screen.queryByRole("dialog", { name: "Tarja informativa" })).toBeNull();
  });

  it("Configurações: paleta pronta não muda os botões; Personalizar Cores marca custom", async () => {
    renderStudio();
    await click(screen.getByRole("tab", { name: "Configurações" }));
    await click(screen.getByRole("button", { name: "Botões" }));
    const btnBefore = (screen.getByLabelText("Fundo do botão primário") as HTMLInputElement).value;
    await click(screen.getByRole("radio", { name: "Paleta Orange" }));
    let saved = await saveAndGetBlueprint();
    expect(saved.theme.colorPalette).toBe("orange");
    expect(saved.theme.primaryBackground).toBe("#F97316");
    expect(saved.theme.btnPrimaryBackground).toBe(btnBefore);

    await click(screen.getByRole("button", { name: "Personalizar Cores" }));
    await act(async () => {
      fireEvent.change(screen.getByLabelText("Cor primária"), { target: { value: "#ABCDEF" } });
    });
    await click(screen.getByRole("button", { name: "Confirmar" }));
    fetchMock.mockClear();
    saved = await saveAndGetBlueprint();
    expect(saved.theme.colorPalette).toBe("custom");
    expect(saved.theme.primaryBackground).toBe("#ABCDEF");
  });

  it("Configurações: par de fontes, arredondamento e layout do cabeçalho", async () => {
    renderStudio();
    await click(screen.getByRole("tab", { name: "Configurações" }));
    await click(screen.getByRole("button", { name: "Fonte" }));
    await click(screen.getByRole("radio", { name: "Fonte Quicksand + Fira Sans" }));
    await click(screen.getByRole("button", { name: "Arredondamento" }));
    await click(screen.getByRole("radio", { name: "Grande" }));
    await click(screen.getByRole("button", { name: "Cabeçalho" }));
    await click(screen.getByRole("radio", { name: /Layout 3/ }));
    const saved = await saveAndGetBlueprint();
    expect(saved.theme.typographyPreset).toBe("friendly");
    expect(saved.theme.headingFont).toBe("Quicksand");
    expect(saved.theme.bodyFont).toBe("Fira Sans");
    expect(saved.theme.radius).toBe("large");
    expect(saved.theme.headerLayout).toBe("layout-3");
  });
});
