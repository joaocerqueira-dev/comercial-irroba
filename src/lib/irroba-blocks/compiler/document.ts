// Documento HTML completo da vitrine (preview standalone do tema LIME).
import { escapeHtml } from "../sanitize";
import type { CompiledExport, StoreBlueprint } from "@/lib/types/blueprint";
import { compileIrrobaExport } from "./export";
import { buildStorefrontContext } from "./context";
import { buildStorefrontCss } from "./css";
import { buildStorefrontRuntime } from "./runtime/storefront";
import { buildStudioInspectorSnippet } from "./runtime/inspector";
import { renderHomeSections } from "./sections/home";
import { renderAnnouncementBar } from "./sections/announcement";
import { renderHeader } from "./sections/header";
import { renderCategoryView } from "./sections/category-view";
import { renderProductView } from "./sections/product-view";
import { renderFooter } from "./sections/footer";
import { renderOverlays } from "./sections/overlays";
import { renderHeroSection } from "./sections/hero";
import { renderCustomSectionHtml } from "./sections/custom";
import { PRINT_STYLE } from "./print-style";

export interface StorefrontCompileOptions {
  /** Injeta inspetor visual estilo Irroba (hover com nome + clique para editar) apenas no Studio. */
  studioInspector?: boolean;
}

function documentHead(bp: StoreBlueprint, ctx: ReturnType<typeof buildStorefrontContext>, extra = ""): string {
  return `<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(bp.brand.name)} — Preview Irroba LIME</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?${ctx.fontsParam}&display=swap" rel="stylesheet" />
  <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,300..500,0..1,-50..200" rel="stylesheet" />
  <style>
${buildStorefrontCss(bp, ctx)}
  </style>${extra}
</head>`;
}

export function compileStorefrontDocument(
  bp: StoreBlueprint,
  precompiledExport?: CompiledExport,
  options?: StorefrontCompileOptions
): string {
  const ctx = buildStorefrontContext(bp);
  const exportPkg = precompiledExport ?? compileIrrobaExport(bp);

  return `<!DOCTYPE html>
<html lang="pt-BR">
${documentHead(bp, ctx)}
<body class="page-common-home common-home theme-_lime">
  ${renderAnnouncementBar(bp, ctx)}

${renderHeader(bp, ctx)}

  <main>
    <!-- 1. VIEW: PÁGINA INICIAL (Ordem dinâmica controlada pelo Editor de Seções) -->
    <div id="irb-view-home" class="storeView active">
      ${renderHomeSections(bp, ctx, exportPkg)}
    </div>

${renderCategoryView(bp)}

${renderProductView(bp, ctx)}
  </main>

${renderFooter(bp)}

${renderOverlays(bp)}

  <script>
${buildStorefrontRuntime(bp, ctx)}
  </script>${options?.studioInspector ? buildStudioInspectorSnippet() : ""}
</body>
</html>`;
}

/** Versão sem inspetor de um documento compilado com `studioInspector` (evita compilar 2x no Studio). */
export function withoutStudioInspector(html: string): string {
  return html.replace(buildStudioInspectorSnippet(), "");
}

/** O que a prévia de uma abertura precisa (formato de `Opening` em proposal/schemas). */
export interface OpeningPreviewInput {
  id: string;
  tipo: "html" | "banner";
  titulo?: string;
  html?: string;
  prefix?: string;
  banner?: { url: string; titulo: string; cta: string };
}

/**
 * Prévia de uma abertura para captura: cabeçalho, tarja e cabeçalho da loja e, abaixo, o
 * bloco HTML ou o Banner v2 com a variação. Sem `<script>` e com as animações congeladas.
 */
export function compileOpeningPreview(bp: StoreBlueprint, opening: OpeningPreviewInput): string {
  let section = "";
  if (opening.tipo === "banner" && opening.banner) {
    const slide = {
      id: `abertura-${opening.id}`,
      imageUrl: opening.banner.url,
      headline: opening.banner.titulo,
      subheadline: "",
      ctaText: opening.banner.cta,
      ctaHref: "#vitrines",
      mode: "editorial" as const,
      enabled: true,
    };
    const withSlide: StoreBlueprint = { ...bp, sections: { ...bp.sections, heroSlides: [slide] } };
    section = renderHeroSection(withSlide, buildStorefrontContext(withSlide));
  } else if (opening.tipo === "html" && opening.html) {
    const visible = bp.products.filter((p) => p.visible !== false);
    section = renderCustomSectionHtml(
      { id: `abertura-${opening.id}`, kind: "html", title: opening.titulo ?? `Abertura ${opening.id}`, width: "full", html: opening.html, prefix: opening.prefix },
      bp,
      new Map(visible.map((p) => [p.id, p])),
      visible,
    );
  }
  const ctx = buildStorefrontContext(bp);
  return `<!DOCTYPE html>
<html lang="pt-BR">
${documentHead(bp, ctx, PRINT_STYLE)}
<body class="page-common-home common-home theme-_lime">
  ${renderAnnouncementBar(bp, ctx)}

${renderHeader(bp, ctx)}

  <main>
    <div id="irb-view-home" class="storeView active">
      ${section}
    </div>
  </main>
</body>
</html>`;
}

export interface HomeCaptureOptions {
  /** Sem rodapé: as propostas de outras lojas na conferência não mostram contato nem CNPJ. */
  footer?: boolean;
}

/**
 * A home inteira para captura (conferência da proposta): cabeçalho, tarja, as seções da home
 * na ordem do editor e o rodapé. Sem `<script>` (a captura roda com JavaScript desligado),
 * com as animações congeladas e as imagens carregando sem esperar a rolagem.
 */
export function compileHomeCapture(bp: StoreBlueprint, options: HomeCaptureOptions = {}): string {
  const ctx = buildStorefrontContext(bp);
  const sections = renderHomeSections(bp, ctx, compileIrrobaExport(bp));
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
${documentHead(bp, ctx, PRINT_STYLE)}
<body class="page-common-home common-home theme-_lime">
  ${renderAnnouncementBar(bp, ctx)}

${renderHeader(bp, ctx)}

  <main>
    <div id="irb-view-home" class="storeView active">
      ${sections}
    </div>
  </main>
${options.footer === false ? "" : renderFooter(bp)}
</body>
</html>`;
  // Sem JavaScript, nada roda; e imagem "lazy" fora da tela não carregaria na captura de página inteira
  return html.replace(/<script\b[\s\S]*?<\/script\s*>/gi, "").replace(/\sloading="lazy"/gi, "");
}
