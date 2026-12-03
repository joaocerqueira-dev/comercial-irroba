"use client";

import { forwardRef, useEffect, useRef, useState } from "react";
import { PREVIEW_IFRAME_SANDBOX } from "@/lib/security/preview-isolation";

export type PreviewDevice = "desktop" | "tablet" | "mobile";

/** Largura lógica (px CSS dentro do iframe) de cada aparelho. O desktop usa a disponível, se maior. */
export const PREVIEW_DEVICE_WIDTH: Record<PreviewDevice, number> = {
  desktop: 1280,
  tablet: 768,
  mobile: 390,
};

/** Moldura (borda) em volta do iframe, em px lógicos. */
const FRAME_BORDER: Record<PreviewDevice, number> = { desktop: 0, tablet: 8, mobile: 8 };

export interface PreviewLayout {
  /** Largura do conteúdo do iframe (px lógicos). */
  logicalWidth: number;
  /** Altura do conteúdo do iframe (px lógicos). */
  logicalHeight: number;
  /** Borda da moldura (px lógicos). */
  border: number;
  /** Escala aplicada com `transform: scale()` (≤ 1). */
  scale: number;
  /** Tamanho ocupado na página depois da escala. */
  outerWidth: number;
  outerHeight: number;
}

/**
 * Como no editor da Irroba: o iframe é renderizado na largura lógica do aparelho (desktop: 1280 px
 * ou a área disponível, se maior) e reduzido com `transform: scale()` para caber. Assim a prévia
 * desktop mostra o layout desktop mesmo com a área menor que 1024 px. Tablet e mobile só escalam
 * se não couberem. A altura lógica é a disponível dividida pela escala, para ocupar a área toda.
 */
export function computePreviewLayout(device: PreviewDevice, availWidth: number, availHeight: number): PreviewLayout {
  const border = FRAME_BORDER[device];
  const base = PREVIEW_DEVICE_WIDTH[device];
  const logicalWidth = device === "desktop" ? Math.max(base, Math.floor(availWidth)) : base;
  const boxWidth = logicalWidth + border * 2;
  const scale = availWidth > 0 ? Math.min(1, availWidth / boxWidth) : 1;
  const boxHeight = availHeight > 0 ? availHeight / scale : 800;
  return {
    logicalWidth,
    logicalHeight: Math.max(0, Math.floor(boxHeight - border * 2)),
    border,
    scale,
    outerWidth: boxWidth * scale,
    outerHeight: boxHeight * scale,
  };
}

interface ScaledPreviewFrameProps {
  device: PreviewDevice;
  srcDoc: string;
  title: string;
}

/** Iframe da prévia em largura lógica fixa, escalado para caber na área disponível. */
export const ScaledPreviewFrame = forwardRef<HTMLIFrameElement, ScaledPreviewFrameProps>(function ScaledPreviewFrame(
  { device, srcDoc, title },
  iframeRef
) {
  const areaRef = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => setAvail({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = computePreviewLayout(device, avail.w, avail.h);
  const radius = device === "mobile" ? 28 : device === "tablet" ? 22 : 12;

  return (
    <div ref={areaRef} data-preview-area className="flex h-full w-full min-w-0 items-start justify-center overflow-hidden">
      <div
        className="relative shrink-0"
        style={{ width: layout.outerWidth, height: layout.outerHeight }}
        data-preview-scale={layout.scale.toFixed(4)}
      >
        <div
          className={`absolute left-0 top-0 overflow-hidden bg-white shadow-xl ${
            layout.border > 0 ? "border-irroba-ink" : ""
          }`}
          style={{
            width: layout.logicalWidth + layout.border * 2,
            height: layout.logicalHeight + layout.border * 2,
            borderWidth: layout.border,
            borderStyle: layout.border > 0 ? "solid" : undefined,
            borderRadius: radius,
            transform: layout.scale < 1 ? `scale(${layout.scale})` : undefined,
            transformOrigin: "top left",
          }}
        >
          <iframe
            ref={iframeRef}
            srcDoc={srcDoc}
            // Sem allow-same-origin: o HTML gerado não alcança o DOM/cookies do app.
            // O estado inicial chega por postMessage (irb-studio:ready → set-state).
            sandbox={PREVIEW_IFRAME_SANDBOX}
            title={title}
            className="block border-0 bg-white"
            style={{ width: layout.logicalWidth, height: layout.logicalHeight }}
          />
        </div>
      </div>
    </div>
  );
});
