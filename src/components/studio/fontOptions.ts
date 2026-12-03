import { ALLOWED_FONTS } from "@/lib/layout-patterns/typography";
import { LIME_TYPOGRAPHY_PRESETS } from "@/lib/layout-patterns/lime-presets";

/** Fontes dos pares da tela Configurações (Tema LIME), ex.: Quicksand e Fira Sans. */
export const LIME_PRESET_FONTS: readonly string[] = Array.from(
  new Set(Object.values(LIME_TYPOGRAPHY_PRESETS).flatMap((p) => [p.heading, p.body]))
);

/**
 * Fontes do seletor do Studio: as de src/lib/layout-patterns/typography.ts (mesmas da IA)
 * mais as dos pares do LIME que ainda não estiverem lá.
 */
export const FONT_OPTIONS: string[] = Array.from(new Set([...ALLOWED_FONTS, ...LIME_PRESET_FONTS]));

/** Folha do Google Fonts para mostrar as amostras das fontes na tela Configurações. */
export function googleFontsHref(families: readonly string[]): string {
  const params = Array.from(new Set(families))
    .filter((f) => /^[A-Za-z0-9 ]+$/.test(f))
    .map((f) => `family=${f.trim().replace(/ /g, "+")}:wght@400;700`)
    .join("&");
  return `https://fonts.googleapis.com/css2?${params}&display=swap`;
}
