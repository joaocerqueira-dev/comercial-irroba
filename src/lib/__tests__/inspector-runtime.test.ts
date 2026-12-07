// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildStudioInspectorSnippet } from "@/lib/irroba-blocks/compiler/runtime/inspector";

/** DOM mínimo do cabeçalho do contrato B (a tarja fica dentro do header, depois do .container). */
const HEADER_DOM = `
<header class="irb-header" data-irb-header>
  <div class="container">
    <div class="headerContent headerContent--layout-1">
      <div class="headerContent_logo"><a id="irb-go-home-logo" href="#"><img alt="logo" /></a></div>
      <nav class="headerContent_categories">
        <a class="categoryLink" id="cat-1" href="#">Roupas</a>
        <ul class="categoriesList categoriesList--sub"><li><a id="sub-1" href="#">Camisetas</a></li></ul>
      </nav>
      <div class="headerContent_search"><button id="irb-toggle-search">Busca</button></div>
      <div class="headerContent_account"><button id="irb-open-account">Conta</button></div>
      <div class="headerContent_cart"><button id="irb-open-cart">Sacola</button></div>
    </div>
  </div>
  <div id="overlineModule" class="overlineModule" data-irb-overline><span id="overline-text">Frete grátis</span></div>
</header>
<main>
  <div id="irb-view-home" class="storeView active"><button id="open-pdp" data-open-pdp="p1">Produto</button></div>
  <div id="irb-view-product" class="storeView"></div>
</main>`;

let parentPost: ReturnType<typeof vi.fn>;

function mountRuntime(extraSetup?: () => void) {
  document.body.innerHTML = HEADER_DOM;
  extraSetup?.();
  parentPost = vi.fn();
  // O inspetor fala com window.parent; no teste o "pai" é um objeto com postMessage espiado
  Object.defineProperty(window, "parent", { configurable: true, value: { postMessage: parentPost } });
  const html = buildStudioInspectorSnippet();
  const script = /<script id="irb-studio-inspector-js"[^>]*>([\s\S]*?)<\/script>/.exec(html)![1]!;
  new Function(script)();
}

function lastSelect() {
  const calls = parentPost.mock.calls.map(([m]) => m).filter((m) => m?.type === "irb-studio:select");
  return calls.at(-1);
}

async function clickAndGetTarget(id: string) {
  document.getElementById(id)!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 30));
  return lastSelect()?.targetId;
}

describe("runtime do inspetor: alvos do cabeçalho (contrato B)", () => {
  beforeEach(() => mountRuntime());

  it("resolve na ordem overline → subcategorias → logo → botões → categorias → header", async () => {
    expect(await clickAndGetTarget("overline-text")).toBe("announcement");
    expect(await clickAndGetTarget("sub-1")).toBe("header-subcategories");
    expect(await clickAndGetTarget("irb-go-home-logo")).toBe("header-logo");
    expect(await clickAndGetTarget("irb-toggle-search")).toBe("header-buttons");
    expect(await clickAndGetTarget("irb-open-cart")).toBe("header-buttons");
    expect(await clickAndGetTarget("cat-1")).toBe("header-nav");
    expect(await clickAndGetTarget("overlineModule")).toBe("announcement");
  });
});

describe("runtime do inspetor: irb-studio:set-page", () => {
  it("abre o primeiro produto sem virar seleção e informa a página no irb-studio:state", async () => {
    const opened = vi.fn();
    mountRuntime(() => {
      // Simula o runtime da vitrine: o card abre a PDP trocando a view ativa
      document.getElementById("open-pdp")!.addEventListener("click", () => {
        opened();
        document.getElementById("irb-view-home")!.classList.remove("active");
        document.getElementById("irb-view-product")!.classList.add("active");
      });
    });
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { type: "irb-studio:set-page", page: "product" },
        source: window.parent as Window,
      })
    );
    await new Promise((r) => setTimeout(r, 10));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(lastSelect()).toBeUndefined();
    expect(parentPost).toHaveBeenCalledWith({ type: "irb-studio:state", page: "product" }, "*");
  });
});

describe("runtime do inspetor: Banner Versão 2 adicionado como seção", () => {
  beforeEach(() =>
    mountRuntime(() => {
      // jsdom não implementa CSS.escape (o runtime usa ao destacar a seção)
      vi.stubGlobal("CSS", { escape: (v: string) => v });
      document.getElementById("irb-view-home")!.insertAdjacentHTML(
        "beforeend",
        `<section class="secondaryBannerSection" id="custom-banner-x" data-irb-section="custom-banner-x" data-irb-custom-section="custom-banner-x" data-irb-custom-title="Campanha"><h2 id="custom-h">Personalizado</h2></section>
<section class="secondaryBannerSection" data-irb-section="secondaryBanner"><h2 id="default-h">Padrão</h2></section>`
      );
    })
  );

  it("clique no banner adicionado edita a própria seção, não o Banner Secundário padrão", async () => {
    expect(await clickAndGetTarget("custom-h")).toBe("custom-section");
    expect(lastSelect()?.customSectionId).toBe("custom-banner-x");
    expect(await clickAndGetTarget("default-h")).toBe("secondaryBanner");
  });
});
