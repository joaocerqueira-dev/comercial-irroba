// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { computePreviewLayout } from "@/components/studio/ScaledPreviewFrame";
import { FloatingEditorPanel, PREVIEW_HEADER_CLEARANCE, initialPanelPosition } from "@/components/studio/FloatingEditorPanel";

afterEach(() => cleanup());

describe("computePreviewLayout", () => {
  it("Desktop em área de 998 px: renderiza em 1280 lógicos e escala para caber", () => {
    const l = computePreviewLayout("desktop", 998, 700);
    expect(l.logicalWidth).toBe(1280);
    expect(l.scale).toBeCloseTo(998 / 1280, 5);
    expect(l.outerWidth).toBeCloseTo(998, 5);
    expect(l.outerHeight).toBeCloseTo(700, 5);
    expect(l.logicalHeight).toBe(Math.floor(700 / (998 / 1280)));
  });

  it("Desktop com área maior que 1280 usa a largura disponível, sem escala", () => {
    const l = computePreviewLayout("desktop", 1500, 800);
    expect(l.logicalWidth).toBe(1500);
    expect(l.scale).toBe(1);
  });

  it("Tablet (768) e Mobile (390) não escalam quando cabem", () => {
    expect(computePreviewLayout("tablet", 998, 700)).toMatchObject({ logicalWidth: 768, scale: 1, logicalHeight: 700 - 16 });
    expect(computePreviewLayout("mobile", 998, 700)).toMatchObject({ logicalWidth: 390, scale: 1 });
  });

  it("Tablet escala quando a área é menor que o aparelho com a moldura", () => {
    const l = computePreviewLayout("tablet", 600, 700);
    expect(l.logicalWidth).toBe(768);
    expect(l.scale).toBeCloseTo(600 / (768 + 16), 5);
    expect(l.outerWidth).toBeCloseTo(600, 5);
  });
});

describe("FloatingEditorPanel: posição inicial e Esc", () => {
  it("abre abaixo do cabeçalho da prévia, encostado à direita da área", () => {
    const p = initialPanelPosition({ width: 1600, height: 900 }, { top: 120, right: 1580 });
    expect(p.y).toBe(120 + PREVIEW_HEADER_CLEARANCE);
    expect(p.x).toBe(1580 - 16 - 340);
  });

  it("sem área da prévia cai no canto superior direito", () => {
    expect(initialPanelPosition({ width: 1600, height: 900 }, null)).toEqual({ x: 1600 - 340 - 24, y: 112 });
  });

  it("Esc num campo de texto não fecha; fora dele fecha", () => {
    const onClose = vi.fn();
    render(
      <FloatingEditorPanel title="Cabeçalho" onClose={onClose}>
        <label>
          Texto
          <input type="text" />
        </label>
        <button type="button">Outro</button>
      </FloatingEditorPanel>
    );
    fireEvent.keyDown(screen.getByLabelText("Texto"), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("button", { name: "Outro" }), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
