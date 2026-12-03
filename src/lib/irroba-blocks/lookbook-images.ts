import type { StoreBlueprint } from "@/lib/types/blueprint";

/**
 * Fotos do Lookbook & Manifesto (Conteúdo HTML).
 *
 * Sem foto própria, o Lookbook cai em imagens de mosaico/produtos, nunca nas dos banners
 * (Banner Versão 2): antes ele reaproveitava a imagem do Banner Secundário/Principal, e
 * trocar o banner trocava junto a foto do bloco HTML.
 */
export function resolveLookbookImages(bp: StoreBlueprint): { main: string; inset: string } {
  const lookbook = bp.sections.lookbook;
  if (!lookbook) return legacyLookbookImages(bp);
  const visibleProducts = bp.products.filter((p) => p.visible !== false);
  const detailProduct = visibleProducts[1] ?? visibleProducts[0];
  return {
    main:
      lookbook.mainImageUrl ||
      bp.sections.moodBanners?.[0]?.imageUrl ||
      visibleProducts[0]?.imageUrl ||
      "",
    inset: lookbook.insetImageUrl || detailProduct?.imageUrl || "",
  };
}

/** Fotos que o Lookbook exibia antes de ter `sections.lookbook` (regra antiga, com banners). */
function legacyLookbookImages(bp: StoreBlueprint): { main: string; inset: string } {
  const visibleProducts = bp.products.filter((p) => p.visible !== false);
  const detailProduct = visibleProducts[1] ?? visibleProducts[0];
  return {
    main:
      bp.sections.secondaryBanner?.imageUrl ||
      bp.sections.moodBanners?.[0]?.imageUrl ||
      visibleProducts[0]?.imageUrl ||
      bp.sections.hero.imageUrl ||
      "",
    inset: detailProduct?.imageUrl || bp.sections.hero.imageUrl || "",
  };
}

/**
 * Blueprints antigos não têm `sections.lookbook`: a foto exibida era a do banner.
 * Grava essa foto como própria do Lookbook (mesma aparência), para que editar o
 * banner deixe de alterar o bloco HTML.
 */
export function pinLegacyLookbookImages(bp: StoreBlueprint): StoreBlueprint {
  if (bp.sections.lookbook) return bp;
  const { main, inset } = legacyLookbookImages(bp);
  return {
    ...bp,
    sections: {
      ...bp.sections,
      lookbook: { eyebrow: "01 / Manifesto", mainImageUrl: main, insetImageUrl: inset },
    },
  };
}
