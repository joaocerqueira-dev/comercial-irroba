// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ElementInspectorPanel } from "@/components/studio/ElementInspectorPanel";
import { displayedLogoSide, isDiscreteStep, logoPairRatio, resizeLogoPair } from "@/components/studio/inspector/HeaderInspector";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { makeSampleExtracted } from "@/lib/__tests__/fixtures";
import type { StoreBlueprint } from "@/lib/types/blueprint";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("isDiscreteStep", () => {
  it("passo de 1 sem inputType é passo; digitação ou salto maior não é", () => {
    expect(isDiscreteStep(200, 201, undefined)).toBe(true);
    expect(isDiscreteStep(200, 199, "")).toBe(true);
    expect(isDiscreteStep(20, 201, undefined)).toBe(false);
    expect(isDiscreteStep(20, 21, "insertText")).toBe(false);
    expect(isDiscreteStep(201, 20, "deleteContentBackward")).toBe(false);
  });
});

describe("resizeLogoPair", () => {
  it("mantém a proporção do valor salvo (200×40 → largura 180 = 180×36)", () => {
    expect(resizeLogoPair("w", 180, { w: 200, h: 40 }, 200 / 40)).toEqual({ w: 180, h: 36 });
    expect(resizeLogoPair("h", 20, { w: 200, h: 40 }, 200 / 40)).toEqual({ w: 100, h: 20 });
  });

  it("nunca arredonda o outro lado para 0 quando o valor digitado é maior que 0", () => {
    expect(resizeLogoPair("w", 1, { w: 2000, h: 10 }, 200)).toEqual({ w: 1, h: 1 });
    expect(resizeLogoPair("h", 1, { w: 10, h: 2000 }, 10 / 2000)).toEqual({ w: 1, h: 1 });
  });

  it("valor 0 (automático) ou sem proporção altera só o lado editado", () => {
    expect(resizeLogoPair("w", 0, { w: 200, h: 40 }, 5)).toEqual({ w: 0, h: 40 });
    expect(resizeLogoPair("w", 150, { w: 0, h: 40 }, null)).toEqual({ w: 150, h: 40 });
  });
});

describe("proporção a partir do automático", () => {
  const natural = { w: 71, h: 40 };
  it("usa a salva quando os dois lados > 0; senão a natural; sem imagem, nenhuma", () => {
    expect(logoPairRatio({ w: 200, h: 40 }, natural)).toBe(5);
    expect(logoPairRatio({ w: 0, h: 0 }, natural)).toBe(71 / 40);
    expect(logoPairRatio({ w: 120, h: 0 }, natural)).toBe(71 / 40);
    expect(logoPairRatio({ w: 120, h: 0 }, null)).toBeNull();
  });

  it("tamanho exibido de um lado em 0 vem da imagem natural, escalada pelo outro lado", () => {
    expect(displayedLogoSide("w", { w: 0, h: 0 }, natural)).toBe(71);
    expect(displayedLogoSide("h", { w: 0, h: 0 }, natural)).toBe(40);
    expect(displayedLogoSide("h", { w: 120, h: 0 }, natural)).toBe(68);
    expect(displayedLogoSide("w", { w: 0, h: 80 }, natural)).toBe(142);
    expect(displayedLogoSide("h", { w: 120, h: 0 }, null)).toBe(0);
    expect(displayedLogoSide("w", { w: 120, h: 0 }, null)).toBe(120);
    // Imagem grande (1920x1081): com 0x0 o preview exibe 40px de altura, não o tamanho original
    const big = { w: 1920, h: 1081 };
    expect(displayedLogoSide("h", { w: 0, h: 0 }, big)).toBe(40);
    expect(displayedLogoSide("w", { w: 0, h: 0 }, big)).toBe(71);
    // Sem imagem carregada a altura exibida com 0x0 continua conhecida (40)
    expect(displayedLogoSide("h", { w: 0, h: 0 }, null)).toBe(40);
    expect(displayedLogoSide("w", { w: 0, h: 0 }, null)).toBe(0);
  });
});

function Harness({ initial }: { initial: StoreBlueprint }) {
  const [bp, setBp] = useState(initial);
  return (
    <>
      <output data-testid="size">
        {bp.visualOverrides.header.logoSize.widthPx}x{bp.visualOverrides.header.logoSize.heightPx}
      </output>
      <ElementInspectorPanel
        previewId="p1"
        bp={bp}
        baselineBp={initial}
        selection={{ targetId: "header-logo", label: "header-logo" }}
        onUpdateBp={(fn) => setBp((prev) => fn(prev))}
        onSelect={vi.fn()}
        onToggleSection={vi.fn()}
        onMoveSection={vi.fn()}
        onDownloadBenefitsPng={vi.fn()}
      />
    </>
  );
}

describe("Logotipo: Largura / Altura", () => {
  function setup() {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.visualOverrides.header.logoSize = { ...bp.visualOverrides.header.logoSize, widthPx: 200, heightPx: 40 };
    render(<Harness initial={bp} />);
    return {
      width: screen.getByLabelText("Largura / Altura: Largura (px)") as HTMLInputElement,
      height: screen.getByLabelText("Largura / Altura: Altura (px)") as HTMLInputElement,
      size: () => screen.getByTestId("size").textContent,
    };
  }

  it("digitar não reescala a cada tecla; ao sair do campo aplica a proporção", () => {
    const { width, height, size } = setup();
    fireEvent.change(width, { target: { value: "1" } });
    fireEvent.change(width, { target: { value: "18" } });
    fireEvent.change(width, { target: { value: "180" } });
    expect(size()).toBe("200x40");
    expect(height.value).toBe("40");
    fireEvent.blur(width);
    expect(size()).toBe("180x36");
    expect(height.value).toBe("36");
  });

  it("Enter confirma e edições seguidas usam a proporção original", () => {
    const { width, size } = setup();
    fireEvent.change(width, { target: { value: "7" } });
    fireEvent.keyDown(width, { key: "Enter" });
    expect(size()).toBe("7x1");
    fireEvent.change(width, { target: { value: "180" } });
    fireEvent.keyDown(width, { key: "Enter" });
    expect(size()).toBe("180x36");
  });

  it("seta do spinner (input sem inputType, ±1) aplica na hora com a proporção", () => {
    const { width, height, size } = setup();
    fireEvent.change(width, { target: { value: "201" } });
    expect(size()).toBe("201x40");
    expect(height.value).toBe("40");
    fireEvent.change(width, { target: { value: "200" } });
    expect(size()).toBe("200x40");
    fireEvent.change(height, { target: { value: "41" } });
    expect(size()).toBe("205x41");
    expect(width.value).toBe("205");
  });

  it("digitação que muda 1 unidade continua só no rascunho", () => {
    const { width, size } = setup();
    // Simula o InputEvent de digitação (com inputType) que leva 200 a 201.
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(width, "201");
    width.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "1" }));
    expect(width.value).toBe("201");
    expect(size()).toBe("200x40");
    fireEvent.blur(width);
    expect(size()).toBe("201x40");
  });

  it("ArrowUp / ArrowDown aplicam na hora, mantendo a proporção salva", () => {
    const { width, height, size } = setup();
    for (let i = 0; i < 10; i++) fireEvent.keyDown(width, { key: "ArrowDown" });
    expect(size()).toBe("190x38");
    expect(width.value).toBe("190");
    expect(height.value).toBe("38");
    for (let i = 0; i < 10; i++) fireEvent.keyDown(width, { key: "ArrowUp" });
    expect(size()).toBe("200x40");
    fireEvent.keyDown(height, { key: "ArrowUp" });
    expect(size()).toBe("205x41");
  });

  it("seta a partir de um rascunho digitado parte do valor do rascunho", () => {
    const { width, size } = setup();
    fireEvent.change(width, { target: { value: "100" } });
    expect(size()).toBe("200x40");
    fireEvent.keyDown(width, { key: "ArrowUp" });
    expect(size()).toBe("101x20");
  });

  it("Escape descarta o rascunho", () => {
    const { width, size } = setup();
    fireEvent.change(width, { target: { value: "50" } });
    fireEvent.keyDown(width, { key: "Escape" });
    fireEvent.blur(width);
    expect(size()).toBe("200x40");
    expect(width.value).toBe("200");
  });
});

/** Image falsa: "carrega" no próximo microtask com o tamanho natural informado. */
function stubImage(naturalWidth: number, naturalHeight: number) {
  class FakeImage {
    onload: (() => void) | null = null;
    naturalWidth = naturalWidth;
    naturalHeight = naturalHeight;
    set src(_v: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  vi.stubGlobal("Image", FakeImage);
}

describe("Logotipo: Largura / Altura a partir do automático (0×0)", () => {
  async function setup(withImage: boolean) {
    if (withImage) stubImage(71, 40);
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.brand.logoUrl = "https://exemplo.test/logo.png";
    bp.visualOverrides.header.home.logo.url = "";
    bp.visualOverrides.header.logoSize = { ...bp.visualOverrides.header.logoSize, widthPx: 0, heightPx: 0 };
    render(<Harness initial={bp} />);
    await act(async () => {
      await Promise.resolve();
    });
    return {
      width: screen.getByLabelText("Largura / Altura: Largura (px)") as HTMLInputElement,
      height: screen.getByLabelText("Largura / Altura: Altura (px)") as HTMLInputElement,
      size: () => screen.getByTestId("size").textContent,
    };
  }

  it("largura digitada usa a proporção natural da imagem (71×40)", async () => {
    const { width, size } = await setup(true);
    fireEvent.change(width, { target: { value: "120" } });
    fireEvent.blur(width);
    expect(size()).toBe("120x68");
  });

  it("seta na altura em 0 parte do tamanho exibido, não de 0", async () => {
    const { width, height, size } = await setup(true);
    fireEvent.keyDown(height, { key: "ArrowUp" });
    expect(size()).toBe("73x41");
    expect(width.value).toBe("73");
  });

  it("seta na largura em 0 parte do natural", async () => {
    const { width, size } = await setup(true);
    fireEvent.keyDown(width, { key: "ArrowUp" });
    expect(size()).toBe("72x41");
  });

  it("spinner (input sem inputType) a partir de 0 também parte do tamanho exibido", async () => {
    const { height, size } = await setup(true);
    fireEvent.change(height, { target: { value: "1" } });
    expect(size()).toBe("73x41");
  });

  it("sem imagem: largura digitada deixa a altura automática e a seta na altura não grava 1px", async () => {
    const { width, height, size } = await setup(false);
    fireEvent.change(width, { target: { value: "120" } });
    fireEvent.blur(width);
    expect(size()).toBe("120x0");
    fireEvent.keyDown(height, { key: "ArrowUp" });
    expect(size()).toBe("120x0");
    fireEvent.change(height, { target: { value: "1" } });
    expect(size()).toBe("120x0");
    expect(height.value).toBe("0");
    fireEvent.keyDown(width, { key: "ArrowUp" });
    expect(size()).toBe("121x0");
  });
});

describe("Cabeçalho: campos ocultos", () => {
  it("não mostra a 'Cor de fundo secundária'", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    render(<Harness initial={bp} />);
    fireEvent.click(screen.getByRole("button", { name: "Aparência padrão do menu" }));
    expect(screen.getByRole("button", { name: "Aparência padrão do menu" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByText("Cor de fundo secundária")).toBeNull();
  });
});
