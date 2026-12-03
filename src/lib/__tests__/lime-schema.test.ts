import { describe, expect, it } from "vitest";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import {
  applyColorPalette,
  applyTypographyPreset,
  LIME_ANNOUNCEMENT_DEFAULTS,
  LIME_COLOR_PALETTES,
  LIME_HEADER_DEFAULTS,
  LIME_TYPOGRAPHY_PRESETS,
} from "@/lib/layout-patterns";
import {
  HeaderOverridesSchema,
  normalizeHeaderOverrides,
  StoreBlueprintSchema,
  type PaletteId,
  type TypographyPresetId,
} from "@/lib/types/blueprint";
import { makeSampleExtracted } from "./fixtures";

/** Header no formato gravado antes da Fase 1 do LIME. */
const LEGACY_HEADER = {
  position: "overlay",
  expanded: true,
  gradientTransition: true,
  background: "#123456",
  foreground: "#abcdef",
  backgroundOpacity: 0.4,
  blurPx: 12,
  highContrastLogoOnHover: true,
  categoryCase: "normal",
  logoHeightPx: 60,
  linkHoverColor: "#ff0000",
  linkHoverStyle: "pill",
  linkHoverBackground: "#eeeeee",
};

/** Blueprint atual convertido para o formato antigo (sem nenhum campo da Fase 1). */
function makeLegacyBlueprint(): Record<string, unknown> {
  const bp = JSON.parse(JSON.stringify(buildHeuristicBlueprint(makeSampleExtracted())));
  bp.visualOverrides.header = { ...LEGACY_HEADER };
  delete bp.theme.colorPalette;
  delete bp.theme.typographyPreset;
  delete bp.theme.typography;
  bp.visualOverrides.announcement = { background: "#111827", foreground: "#FFFFFF" };
  for (const cat of bp.sections.categories) delete cat.children;
  return bp;
}

describe("migração do header antigo (normalizeHeaderOverrides)", () => {
  const parsed = HeaderOverridesSchema.parse(LEGACY_HEADER);

  it("mapeia position por escopo (overlay só fixa a Home)", () => {
    expect(parsed.home.position).toBe("fixed");
    expect(parsed.otherPages.position).toBe("sticky");
    const cases = [
      ["overlay", "fixed", "sticky"],
      ["sticky", "sticky", "sticky"],
      ["default", "relative", "relative"],
    ] as const;
    for (const [legacy, home, otherPages] of cases) {
      const h = HeaderOverridesSchema.parse({ ...LEGACY_HEADER, position: legacy });
      expect(h.home.position).toBe(home);
      expect(h.otherPages.position).toBe(otherPages);
    }
  });

  it("sem position antiga, cada escopo usa o seu padrão", () => {
    const rest: Record<string, unknown> = { ...LEGACY_HEADER };
    delete rest.position;
    const h = HeaderOverridesSchema.parse(rest);
    expect(h.home.position).toBe("fixed");
    expect(h.otherPages.position).toBe("sticky");
  });

  it("expanded vira filled e gradientTransition vira gradientEnabled", () => {
    expect(parsed.filled).toBe(true);
    expect(parsed.home.gradientEnabled).toBe(true);
    expect(HeaderOverridesSchema.parse({ ...LEGACY_HEADER, expanded: false }).filled).toBe(false);
  });

  it("background vira menu.background e menuHover.background", () => {
    expect(parsed.home.menu.background).toBe("#123456");
    expect(parsed.home.menuHover.background).toBe("#123456");
  });

  it("backgroundOpacity e blurPx vão para o menu", () => {
    expect(parsed.home.menu.opacity).toBe(0.4);
    expect(parsed.home.menu.blurPx).toBe(12);
  });

  it("foreground vai para botões, busca, links e ícones do mobile", () => {
    const s = parsed.home;
    expect(s.buttons.foreground).toBe("#abcdef");
    expect(s.buttonsHover.foreground).toBe("#abcdef");
    expect(s.buttons.searchForeground).toBe("#abcdef");
    expect(s.buttonsHover.searchForeground).toBe("#abcdef");
    expect(s.categoryLink.foreground).toBe("#abcdef");
    expect(s.mobileIcons.foreground).toBe("#abcdef");
  });

  it("linkHoverColor vira categoryLink.foregroundHover", () => {
    expect(parsed.home.categoryLink.foregroundHover).toBe("#ff0000");
  });

  it("botões e ícones do mobile herdam o fundo e a opacidade antigos", () => {
    const s = parsed.home;
    for (const bg of [
      s.buttons.background,
      s.buttonsHover.background,
      s.mobileIcons.background,
      s.mobileIcons.backgroundHover,
    ]) {
      expect(bg).toBe("#123456");
    }
    for (const op of [
      s.buttons.opacity,
      s.buttonsHover.opacity,
      s.mobileIcons.opacity,
      s.mobileIcons.opacityHover,
    ]) {
      expect(op).toBe(0.4);
    }
  });

  it("header antigo escuro não ganha ícones claros sobre fundo branco nem links pretos no hover", () => {
    const h = HeaderOverridesSchema.parse({
      background: "#111827",
      foreground: "#FFFFFF",
      backgroundOpacity: 1,
      blurPx: 0,
    });
    for (const scope of [h.home, h.otherPages]) {
      expect(scope.menu.background).toBe("#111827");
      expect(scope.buttons.background).toBe("#111827");
      expect(scope.buttonsHover.background).toBe("#111827");
      expect(scope.mobileIcons.background).toBe("#111827");
      expect(scope.mobileIcons.backgroundHover).toBe("#111827");
      expect(scope.buttons.foreground).toBe("#FFFFFF");
      expect(scope.mobileIcons.foreground).toBe("#FFFFFF");
      expect(scope.categoryLink.foreground).toBe("#FFFFFF");
      // Sem linkHoverColor, o hover do link usa o foreground antigo (não o #000000 do default).
      expect(scope.categoryLink.foregroundHover).toBe("#FFFFFF");
    }
  });

  it("header antigo transparente (opacidade 0) tem blur 0 e botões transparentes", () => {
    const h = HeaderOverridesSchema.parse({ ...LEGACY_HEADER, backgroundOpacity: 0, blurPx: 12 });
    expect(h.home.menu.opacity).toBe(0);
    expect(h.home.menu.blurPx).toBe(0);
    expect(h.otherPages.menu.blurPx).toBe(0);
    expect(h.home.buttons.opacity).toBe(0);
    expect(h.home.mobileIcons.opacityHover).toBe(0);
  });

  it("categoryCase vira categoryLink.transform (normal -> none)", () => {
    expect(parsed.home.categoryLink.transform).toBe("none");
    expect(
      HeaderOverridesSchema.parse({ ...LEGACY_HEADER, categoryCase: "capitalize" }).home.categoryLink
        .transform
    ).toBe("capitalize");
  });

  it("highContrastLogoOnHover vira logo.hoverFilter", () => {
    expect(parsed.home.logo.hoverFilter).toBe("grayscale(100%) invert(1)");
    expect(
      HeaderOverridesSchema.parse({ ...LEGACY_HEADER, highContrastLogoOnHover: false }).home.logo.hoverFilter
    ).toBe("none");
  });

  it("logoHeightPx vira logoSize.heightPx; o resto do logoSize fica automático", () => {
    expect(parsed.logoSize).toEqual({ widthPx: 0, heightPx: 60, mobileWidthPx: 0, mobileHeightPx: 0 });
  });

  it("otherPages é cópia de home (fora a posição)", () => {
    expect({ ...parsed.otherPages, position: parsed.home.position }).toEqual(parsed.home);
    expect(parsed.otherPages).not.toBe(parsed.home);
    expect(parsed.otherPages.menu).not.toBe(parsed.home.menu);
  });

  it("o que falta vem de LIME_HEADER_DEFAULTS", () => {
    expect(parsed.home.subcategory).toEqual(LIME_HEADER_DEFAULTS.home.subcategory);
    expect(parsed.home.categoryLink.fontSize).toBe(14);
    expect(parsed.home.categoryLink.align).toBe("center");
    expect(parsed.home.hideOnScroll).toBe(false);
    expect(parsed.home.logo.url).toBe("");
  });

  it("mantém os campos legados no objeto", () => {
    expect(parsed.position).toBe("overlay");
    expect(parsed.backgroundOpacity).toBe(0.4);
    expect(parsed.linkHoverStyle).toBe("pill");
  });

  it("aplica os defaults antigos de background/foreground quando ausentes", () => {
    const h = HeaderOverridesSchema.parse({ position: "default" });
    expect(h.home.menu.background).toBe("#FFFFFF");
    expect(h.home.buttons.foreground).toBe("#111827");
  });

  it("é idempotente e não altera a entrada", () => {
    const input = JSON.parse(JSON.stringify(LEGACY_HEADER));
    const once = normalizeHeaderOverrides(input);
    expect(input).toEqual(LEGACY_HEADER);
    expect(normalizeHeaderOverrides(once)).toEqual(once);
  });

  it("header novo parcial é completado com os defaults", () => {
    const h = HeaderOverridesSchema.parse({ home: { menu: { background: "#000000" } } });
    expect(h.filled).toBe(false);
    expect(h.home.menu.background).toBe("#000000");
    expect(h.home.menu.opacity).toBe(1);
    expect(h.home.position).toBe("fixed");
    expect(h.otherPages.position).toBe("sticky");
    expect(h.otherPages.menu.background).toBe("#000000");
  });
});

describe("blueprint antigo completo", () => {
  it("passa no StoreBlueprintSchema e recebe os defaults novos", () => {
    const result = StoreBlueprintSchema.safeParse(makeLegacyBlueprint());
    expect(result.success).toBe(true);
    if (!result.success) return;
    const bp = result.data;
    expect(bp.theme.colorPalette).toBe("custom");
    expect(bp.theme.typographyPreset).toBe("custom");
    expect(bp.theme.typography).toEqual({
      title: { sizePx: 24, transform: "none", align: "center", bold: true, italic: false, underline: false },
      text: { sizePx: 14, transform: "none", align: "left", bold: false, italic: false, underline: false },
    });
    const { background, foreground, ...announcementDefaults } = LIME_ANNOUNCEMENT_DEFAULTS;
    expect(background).toBeTruthy();
    expect(foreground).toBeTruthy();
    expect(bp.visualOverrides.announcement).toMatchObject(announcementDefaults);
    expect(bp.visualOverrides.header.home.position).toBe("fixed");
    for (const cat of bp.sections.categories) expect(cat.children).toEqual([]);
  });

  it("sem announcement, o default antigo ganha os campos novos", () => {
    const legacy = makeLegacyBlueprint();
    delete (legacy.visualOverrides as Record<string, unknown>).announcement;
    const bp = StoreBlueprintSchema.parse(legacy);
    expect(bp.visualOverrides.announcement.background).toBe("#111827");
    expect(bp.visualOverrides.announcement.radiusPx).toBeNull();
    expect(bp.visualOverrides.announcement.fontSizePx).toBe(14);
  });

  it("o blueprint gerado hoje passa no schema", () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    expect(StoreBlueprintSchema.safeParse(JSON.parse(JSON.stringify(bp))).success).toBe(true);
  });
});

describe("presets LIME", () => {
  const HEX = /^#[0-9a-f]{6}$/i;

  it("cada paleta tem as 8 cores válidas", () => {
    for (const [id, palette] of Object.entries(LIME_COLOR_PALETTES)) {
      const values = Object.values(palette.colors);
      expect(values, id).toHaveLength(8);
      for (const v of values) expect(v, id).toMatch(HEX);
    }
  });

  it("cada preset de tipografia tem título e texto", () => {
    for (const preset of Object.values(LIME_TYPOGRAPHY_PRESETS)) {
      expect(preset.heading).toBeTruthy();
      expect(preset.body).toBeTruthy();
    }
  });

  it("applyColorPalette troca as 8 cores e não altera os botões", () => {
    const theme = buildHeuristicBlueprint(makeSampleExtracted()).theme;
    const btnKeys = Object.keys(theme).filter((k) => k.startsWith("btn")) as (keyof typeof theme)[];
    for (const id of Object.keys(LIME_COLOR_PALETTES) as PaletteId[]) {
      const next = applyColorPalette(theme, id);
      expect(next.colorPalette).toBe(id);
      for (const k of btnKeys) expect(next[k], `${id}.${k}`).toEqual(theme[k]);
      if (id !== "custom") expect(next).toMatchObject(LIME_COLOR_PALETTES[id].colors);
    }
    expect(applyColorPalette(theme, "custom").primaryBackground).toBe(theme.primaryBackground);
    expect(theme.colorPalette).toBe("custom");
  });

  it("applyTypographyPreset troca as fontes; custom mantém", () => {
    const theme = buildHeuristicBlueprint(makeSampleExtracted()).theme;
    for (const id of Object.keys(LIME_TYPOGRAPHY_PRESETS) as TypographyPresetId[]) {
      const next = applyTypographyPreset(theme, id);
      expect(next.typographyPreset).toBe(id);
      if (id === "custom") {
        expect(next.headingFont).toBe(theme.headingFont);
        expect(next.bodyFont).toBe(theme.bodyFont);
      } else {
        expect(next.headingFont).toBe(LIME_TYPOGRAPHY_PRESETS[id].heading);
        expect(next.bodyFont).toBe(LIME_TYPOGRAPHY_PRESETS[id].body);
      }
    }
  });

  it("LIME_HEADER_DEFAULTS: Home fixa, demais páginas sticky", () => {
    expect(LIME_HEADER_DEFAULTS.home.position).toBe("fixed");
    expect(LIME_HEADER_DEFAULTS.otherPages.position).toBe("sticky");
    expect(LIME_HEADER_DEFAULTS.filled).toBe(false);
  });
});

describe("normalizeHeaderOverrides — robustez (2º code-review)", () => {
  it("ícones do mobile de header antigo escuro mantêm a cor clara ao tocar", () => {
    const out = HeaderOverridesSchema.parse({ background: "#111111", foreground: "#ffffff" });
    for (const scope of [out.home, out.otherPages]) {
      expect(scope.mobileIcons.backgroundHover).toBe("#111111");
      expect(scope.mobileIcons.foregroundHover).toBe("#ffffff");
    }
  });

  it("posição ou caixa legada com nome de propriedade do Object não derruba o parse", () => {
    expect(() => HeaderOverridesSchema.safeParse({ position: "constructor" })).not.toThrow();
    expect(() => HeaderOverridesSchema.safeParse({ categoryCase: "toString" })).not.toThrow();
    const out = HeaderOverridesSchema.safeParse({ categoryCase: "toString" });
    if (out.success) expect(out.data.home.categoryLink.transform).not.toBeTypeOf("function");
  });
});
