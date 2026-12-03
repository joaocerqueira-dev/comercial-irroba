// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ElementInspectorPanel } from "@/components/studio/ElementInspectorPanel";
import { isDiscreteStep, resizeLogoPair } from "@/components/studio/inspector/HeaderInspector";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { makeSampleExtracted } from "@/lib/__tests__/fixtures";
import type { StoreBlueprint } from "@/lib/types/blueprint";

afterEach(() => cleanup());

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

describe("Cabeçalho: campos ocultos", () => {
  it("não mostra a 'Cor de fundo secundária'", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    render(<Harness initial={bp} />);
    fireEvent.click(screen.getByRole("button", { name: "Aparência padrão do menu" }));
    expect(screen.getByRole("button", { name: "Aparência padrão do menu" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.queryByText("Cor de fundo secundária")).toBeNull();
  });
});
