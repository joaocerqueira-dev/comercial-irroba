/**
 * Presets e defaults do Tema LIME (editor de tema da Irroba), Fase 1 do Studio.
 * Valores tirados da tela Configurações e do painel Cabeçalho do LIME
 * (ver .claude/skills/editor-tema-lime/referencia).
 *
 * Este arquivo só importa TIPOS de blueprint.ts: o schema importa os defaults daqui,
 * então uma importação de valor no sentido inverso criaria um ciclo.
 */
import type {
  HeaderScopeStyle,
  PaletteId,
  StoreBlueprint,
  TypographyPresetId,
} from "@/lib/types/blueprint";

type Theme = StoreBlueprint["theme"];

export interface LimePaletteColors {
  primaryBackground: string;
  primaryForeground: string;
  secondaryBackground: string;
  secondaryForeground: string;
  neutralBackground: string;
  neutralForeground: string;
  bodyBackground: string;
  bodyForeground: string;
}

const DEFAULT_PALETTE_COLORS: LimePaletteColors = {
  primaryBackground: "#E7D158",
  primaryForeground: "#171716",
  secondaryBackground: "#171716",
  secondaryForeground: "#FFFFFF",
  neutralBackground: "#968D58",
  neutralForeground: "#171716",
  bodyBackground: "#FFFFFF",
  bodyForeground: "#171716",
};

/**
 * Paletas da tela Configurações, na ordem das amostras do LIME.
 * `custom` ("Personalizada") não tem cores próprias no LIME: as cores são as do usuário.
 * Aqui ela repete a paleta Padrão só como amostra inicial do modal "Personalizar Cores";
 * `applyColorPalette(theme, "custom")` não aplica essas cores.
 */
export const LIME_COLOR_PALETTES: Record<PaletteId, { label: string; colors: LimePaletteColors }> = {
  default: { label: "Padrão", colors: DEFAULT_PALETTE_COLORS },
  orange: {
    label: "Orange",
    colors: {
      primaryBackground: "#F97316",
      primaryForeground: "#FFFFFF",
      secondaryBackground: "#1C1917",
      secondaryForeground: "#FFFFFF",
      neutralBackground: "#FDBA74",
      neutralForeground: "#1C1917",
      bodyBackground: "#FFFAF5",
      bodyForeground: "#1C1917",
    },
  },
  indigo: {
    label: "Indigo",
    colors: {
      primaryBackground: "#4F46E5",
      primaryForeground: "#FFFFFF",
      secondaryBackground: "#1E1B4B",
      secondaryForeground: "#FFFFFF",
      neutralBackground: "#A5B4FC",
      neutralForeground: "#1E1B4B",
      bodyBackground: "#F6F6F6",
      bodyForeground: "#1E1B4B",
    },
  },
  emerald: {
    label: "Emerald",
    colors: {
      primaryBackground: "#10B981",
      primaryForeground: "#113137",
      secondaryBackground: "#113137",
      secondaryForeground: "#FFFFFF",
      neutralBackground: "#A7F3D0",
      neutralForeground: "#113137",
      bodyBackground: "#FFFFFF",
      bodyForeground: "#113137",
    },
  },
  terracotta: {
    label: "Terracotta",
    colors: {
      primaryBackground: "#C47A5A",
      primaryForeground: "#2F1F1A",
      secondaryBackground: "#2F1F1A",
      secondaryForeground: "#FFFFFF",
      neutralBackground: "#EAD2C7",
      neutralForeground: "#2F1F1A",
      bodyBackground: "#FFFFFF",
      bodyForeground: "#2F1F1A",
    },
  },
  sand: {
    label: "Sand",
    colors: {
      primaryBackground: "#C9A27E",
      primaryForeground: "#2B211A",
      secondaryBackground: "#2B211A",
      secondaryForeground: "#FFFFFF",
      neutralBackground: "#EADCCF",
      neutralForeground: "#2B211A",
      bodyBackground: "#FFFFFF",
      bodyForeground: "#2B211A",
    },
  },
  custom: { label: "Personalizada", colors: DEFAULT_PALETTE_COLORS },
};

/**
 * Pares de fontes da tela Configurações (Título + Texto). O label é o nome do par mostrado no card.
 * `custom` repete o par Padrão só como ponto de partida; `applyTypographyPreset(theme, "custom")`
 * não troca as fontes.
 */
export const LIME_TYPOGRAPHY_PRESETS: Record<TypographyPresetId, { label: string; heading: string; body: string }> = {
  default: { label: "Poppins + Poppins", heading: "Poppins", body: "Poppins" },
  modern: { label: "Montserrat + Poppins", heading: "Montserrat", body: "Poppins" },
  classic: { label: "Playfair Display + Lora", heading: "Playfair Display", body: "Lora" },
  clean: { label: "Lato + Roboto", heading: "Lato", body: "Roboto" },
  strong: { label: "Oswald + Cabin", heading: "Oswald", body: "Cabin" },
  friendly: { label: "Quicksand + Fira Sans", heading: "Quicksand", body: "Fira Sans" },
  custom: { label: "Personalizada", heading: "Poppins", body: "Poppins" },
};

function headerScopeDefaults(position: HeaderScopeStyle["position"]): HeaderScopeStyle {
  return {
    position,
    hideOnScroll: false,
    gradientEnabled: false,
    menu: {
      background: "#ffffff",
      backgroundSecondary: "",
      // No LIME o gradiente parte da cor primária e termina na secundária do tema.
      // O schema do header não enxerga o theme, então o default usa a paleta Padrão.
      gradientStart: DEFAULT_PALETTE_COLORS.primaryBackground,
      gradientEnd: DEFAULT_PALETTE_COLORS.secondaryBackground,
      opacity: 1,
      blurPx: 20,
    },
    menuHover: { background: "#ffffff", opacity: 1 },
    buttons: { background: "#ffffff", opacity: 1, foreground: "#000000", searchForeground: "#000000" },
    buttonsHover: { background: "#ffffff", opacity: 1, foreground: "#000000", searchForeground: "#000000" },
    mobileIcons: {
      background: "#ffffff",
      opacity: 1,
      foreground: "#000000",
      backgroundHover: "#ffffff",
      opacityHover: 1,
      foregroundHover: "#000000",
    },
    categoryLink: {
      foreground: "#000000",
      foregroundHover: "#000000",
      fontSize: 14,
      decoration: "none",
      transform: "uppercase",
      align: "center",
    },
    subcategory: {
      background: "#ffffff",
      opacity: 1,
      blurPx: 0,
      foreground: "#000000",
      fontSize: 12,
      decoration: "none",
      transform: "none",
      align: "flex-start",
      bold: false,
      italic: false,
    },
    logo: { url: "", hoverUrl: "", hoverFilter: "none" },
  };
}

/** Defaults do cabeçalho LIME. `logoSize` em 0 = tamanho automático. */
export const LIME_HEADER_DEFAULTS: {
  home: HeaderScopeStyle;
  otherPages: HeaderScopeStyle;
  filled: false;
  logoSize: { widthPx: number; heightPx: number; mobileWidthPx: number; mobileHeightPx: number };
} = {
  home: headerScopeDefaults("fixed"),
  otherPages: headerScopeDefaults("sticky"),
  filled: false,
  logoSize: { widthPx: 0, heightPx: 0, mobileWidthPx: 0, mobileHeightPx: 0 },
};

/**
 * Defaults da tarja (overline). `background`/`foreground` repetem o default atual do schema;
 * os demais são os do LIME. `radiusPx: null` = segue o arredondamento do tema (0 com header.filled).
 */
export const LIME_ANNOUNCEMENT_DEFAULTS = {
  background: "#111827",
  foreground: "#FFFFFF",
  opacity: 1,
  radiusPx: null as number | null,
  fontSizePx: 14 as 12 | 14 | 16 | 18,
  transform: "none" as "none" | "uppercase" | "lowercase" | "capitalize",
  decoration: "none" as "none" | "underline",
  bold: false,
  italic: false,
};

/** Aplica uma paleta ao theme. As cores dos botões (btn*) não mudam. `custom` só marca a paleta. */
export function applyColorPalette<T extends Theme>(theme: T, id: PaletteId): T {
  if (id === "custom") return { ...theme, colorPalette: "custom" };
  return { ...theme, ...LIME_COLOR_PALETTES[id].colors, colorPalette: id };
}

/** Aplica um par de fontes ao theme. `custom` só marca o preset e mantém as fontes atuais. */
export function applyTypographyPreset<T extends Theme>(theme: T, id: TypographyPresetId): T {
  if (id === "custom") return { ...theme, typographyPreset: "custom" };
  const preset = LIME_TYPOGRAPHY_PRESETS[id];
  return { ...theme, headingFont: preset.heading, bodyFont: preset.body, typographyPreset: id };
}
