import { describe, expect, it } from "vitest";
import { chromiumLaunchOptions } from "@/lib/scraper/browser";
import { chromium } from "playwright";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { compileStorefrontDocument } from "@/lib/irroba-blocks/compiler";
import { PREVIEW_IFRAME_SANDBOX } from "@/lib/security/preview-isolation";
import { LIME_HEADER_DEFAULTS } from "@/lib/layout-patterns/lime-presets";
import { makeSampleExtracted } from "./fixtures";

// Fumaça E2E: abre a vitrine compilada num Chromium real (sem rede) e checa erros de JS.
let canLaunch = true;
try {
  const b = await chromium.launch(chromiumLaunchOptions());
  await b.close();
} catch {
  canLaunch = false;
}

describe.skipIf(!canLaunch)("E2E: vitrine compilada", () => {
  it("carrega sem erros de script e com um único h1", async () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const html = compileStorefrontDocument(bp);
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      expect(errors).toEqual([]);
      expect(await page.locator("h1").count()).toBeLessThanOrEqual(1);
    } finally {
      await browser.close();
    }
  }, 30_000);

  it("exibe nome dos elementos no hover e dispara seleção ao clicar no modo Studio Irroba", async () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const studioHtml = compileStorefrontDocument(bp, undefined, { studioInspector: true });
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await page.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
      // Como no Studio: iframe sandbox sem allow-same-origin; o inspetor fala com o pai só por
      // postMessage e o pai filtra pela source (a origem do iframe é "null").
      await page.setContent(
        `<iframe id="f" sandbox="${PREVIEW_IFRAME_SANDBOX}" style="width:1280px;height:900px;border:0"></iframe>`
      );
      await page.evaluate((html) => {
        (window as unknown as { __selectedMsgs: unknown[] }).__selectedMsgs = [];
        const f = document.getElementById("f") as HTMLIFrameElement;
        window.addEventListener("message", (e) => {
          if (e.source === f.contentWindow && e.data && e.data.type === "irb-studio:select") {
            (window as unknown as { __selectedMsgs: unknown[] }).__selectedMsgs.push(e.data);
          }
        });
        f.srcdoc = html;
      }, studioHtml);
      const frameHandle = await page.waitForSelector("#f");
      let frame = await frameHandle.contentFrame();
      for (let i = 0; i < 50 && !(await frame?.$("#irb-studio-hover-title")); i++) {
        await page.waitForTimeout(20);
        frame = await frameHandle.contentFrame();
      }
      if (!frame) throw new Error("iframe sem conteúdo");
      const studio = frame;
      await studio.waitForLoadState("load");

      await studio.locator(".overlineModule").hover();
      expect(await studio.locator("#irb-studio-hover-title").textContent()).toContain("Tarja informativa");

      await studio.locator(".headerContent_logo").hover();
      expect(await studio.locator("#irb-studio-hover-title").textContent()).toContain("Logotipo");

      await studio.locator('[data-irb-section="hero"]').hover();
      expect(await studio.locator("#irb-studio-hover-title").textContent()).toContain("Banner Principal");

      await studio.locator(".headerContent_logo").click();
      await page.waitForTimeout(100);

      const msgs = await page.evaluate(
        () => (window as unknown as { __selectedMsgs: Array<{ targetId: string }> }).__selectedMsgs
      );
      expect(msgs.some((m) => m.targetId === "header-logo")).toBe(true);
    } finally {
      await browser.close();
    }
  }, 30_000);

  it("prévia escalada (Desktop 1280 em scale 0.75): hover e clique acertam o alvo; hover no selecionado não duplica o rótulo", async () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    const studioHtml = compileStorefrontDocument(bp, undefined, { studioInspector: true });
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
      await page.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
      // Igual ao ScaledPreviewFrame: largura lógica 1280, reduzida com transform.
      await page.setContent(
        `<div style="width:960px;height:675px;overflow:hidden"><div style="transform:scale(0.75);transform-origin:top left;width:1280px;height:900px"><iframe id="f" sandbox="${PREVIEW_IFRAME_SANDBOX}" style="width:1280px;height:900px;border:0;display:block"></iframe></div></div>`
      );
      await page.evaluate((html) => {
        (window as unknown as { __selectedMsgs: unknown[] }).__selectedMsgs = [];
        const f = document.getElementById("f") as HTMLIFrameElement;
        window.addEventListener("message", (e) => {
          if (e.source === f.contentWindow && e.data && e.data.type === "irb-studio:select") {
            (window as unknown as { __selectedMsgs: unknown[] }).__selectedMsgs.push(e.data);
          }
        });
        f.srcdoc = html;
      }, studioHtml);
      const frameHandle = await page.waitForSelector("#f");
      let frame = await frameHandle.contentFrame();
      for (let i = 0; i < 50 && !(await frame?.$("#irb-studio-hover-title")); i++) {
        await page.waitForTimeout(20);
        frame = await frameHandle.contentFrame();
      }
      if (!frame) throw new Error("iframe sem conteúdo");
      const studio = frame;
      await studio.waitForLoadState("load");

      // O layout dentro do iframe é o desktop (1280 lógicos), mesmo com 960 px na página.
      expect(await studio.evaluate(() => window.innerWidth)).toBe(1280);

      // Clique pelo mouse da página (coordenadas escaladas) no centro do logo.
      const box = await studio.locator(".headerContent_logo").boundingBox();
      if (!box) throw new Error("logo sem caixa");
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      expect(await studio.locator("#irb-studio-hover-title").textContent()).toContain("Logotipo");
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(100);
      const msgs = await page.evaluate(
        () => (window as unknown as { __selectedMsgs: Array<{ targetId: string }> }).__selectedMsgs
      );
      expect(msgs.some((m) => m.targetId === "header-logo")).toBe(true);

      // Seleção vem do pai (como o Studio faz) e o cursor continua sobre o mesmo alvo.
      await page.evaluate(() => {
        const f = document.getElementById("f") as HTMLIFrameElement;
        f.contentWindow!.postMessage(
          { type: "irb-studio:set-active", selection: { targetId: "header-logo", label: "Logotipo" } },
          "*"
        );
      });
      await page.waitForTimeout(50);
      await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);
      await page.waitForTimeout(50);
      expect(await studio.locator("#irb-studio-active-badge").isVisible()).toBe(true);
      expect(await studio.locator("#irb-studio-hover-badge").isVisible()).toBe(false);
    } finally {
      await browser.close();
    }
  }, 30_000);

  it("mantém logo 100% opaca com navbar transparente em overlay, abre dropdown Entrar/Criar conta com blur e rola mensagens da barra superior", async () => {
    const bp = buildHeuristicBlueprint(makeSampleExtracted());
    bp.visualOverrides.header.home.position = "fixed";
    bp.visualOverrides.header.home.menu.opacity = 0;
    bp.visualOverrides.announcement = {
      ...bp.visualOverrides.announcement,
      background: "#111827",
      foreground: "#FFFFFF",
      messages: ["Mensagem 1", "Mensagem 2"],
      rollingEnabled: true,
      intervalSeconds: 1,
      transitionMode: "slide-up",
    };

    const html = compileStorefrontDocument(bp);
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await page.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
      await page.setContent(html, { waitUntil: "domcontentloaded" });

      // 1) Navbar background 100% transparente sem reduzir opacidade da logo
      const styles = await page.evaluate(() => {
        const hdr = document.querySelector("header.irb-header")!;
        const menu = document.querySelector("header.irb-header .headerContent")!;
        const logo = document.querySelector(".headerContent_logo")!;
        const hero = document.querySelector('[data-irb-section="hero"]')!;
        return {
          hdrBg: getComputedStyle(hdr).backgroundColor,
          menuBg: getComputedStyle(menu).backgroundColor,
          hdrOpacity: getComputedStyle(hdr).opacity,
          logoOpacity: getComputedStyle(logo).opacity,
          hdrTop: hdr.getBoundingClientRect().top,
          heroTop: hero.getBoundingClientRect().top,
        };
      });
      // Fundo do header e do menu (.headerContent) com transparência total
      expect(styles.hdrBg).toMatch(/\/ 0\)$|, 0\)$/);
      expect(styles.menuBg).toMatch(/\/ 0\)$|, 0\)$/);
      expect(styles.hdrOpacity).toBe("1");
      expect(styles.logoOpacity).toBe("1");
      // Com "Fixo na tela" na Home, o hero começa alinhado atrás do header
      expect(Math.abs(styles.heroTop - styles.hdrTop)).toBeLessThanOrEqual(2);

      // 2) Dropdown abaixo do ícone da conta com Entrar / Criar conta e blur no fundo
      await page.locator("#irb-open-account").click();
      expect(await page.locator("#irb-account-dropdown").isVisible()).toBe(true);
      expect(await page.locator("#irb-account-backdrop").isVisible()).toBe(true);
      expect(await page.locator("#irb-account-dropdown").textContent()).toContain("Entrar");
      expect(await page.locator("#irb-account-dropdown").textContent()).toContain("Criar conta");

      // 3) Barra de aviso rolando de Mensagem 1 para Mensagem 2 após 1s
      expect(
        await page
          .locator('.overlineModule__slide[data-overline-idx="0"]')
          .evaluate((el) => el.classList.contains("is-active"))
      ).toBe(true);
      await page.waitForTimeout(1150);
      expect(
        await page
          .locator('.overlineModule__slide[data-overline-idx="1"]')
          .evaluate((el) => el.classList.contains("is-active"))
      ).toBe(true);
    } finally {
      await browser.close();
    }
  }, 30_000);

  it("remove Início da navbar, desliza barra horizontalmente, filtra na lateral esquerda, exibe rodapé LIME e seleciona seção customizada no inspetor", async () => {
    const sample = makeSampleExtracted();
    const firstCatLabel = sample.categories[0]?.label || "Calçados";
    sample.products = [
      ...sample.products,
      {
        id: "p-full-price",
        title: "Cinto Preço Cheio",
        price: 150,
        imageUrl: "https://cdn.example.com/cinto.jpg",
        images: ["https://cdn.example.com/cinto.jpg"],
        category: firstCatLabel,
        categories: [firstCatLabel],
      },
      {
        id: "p-promo",
        title: "Bolsa Promo",
        price: 120,
        compareAtPrice: 200,
        imageUrl: "https://cdn.example.com/bolsa.jpg",
        images: ["https://cdn.example.com/bolsa.jpg"],
        category: firstCatLabel,
        categories: [firstCatLabel],
      },
    ];
    const bp = buildHeuristicBlueprint(sample);
    bp.visualOverrides.announcement.transitionMode = "slide-horizontal";
    bp.visualOverrides.announcement.intervalSeconds = 1;
    bp.visualOverrides.announcement.messages = ["Aviso A", "Aviso B"];
    bp.sections.customSections = [
      {
        id: "custom-html-e2e",
        kind: "html",
        title: "Seção Custom E2E",
        width: "container",
        html: '<div id="e2e-custom-box" style="padding:24px;">Conteúdo Custom E2E</div>',
      },
    ];
    bp.sections.layout = [
      { id: "hero", label: "Hero", irrobaModule: "Banner Versão 2", enabled: true },
      {
        id: "custom-html-e2e",
        label: "Seção Custom E2E",
        irrobaModule: "Conteúdo HTML",
        enabled: true,
        isCustom: true,
        customKind: "html",
      },
    ];

    const html = compileStorefrontDocument(bp, undefined, { studioInspector: true });
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await page.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
      await page.setContent(html, { waitUntil: "domcontentloaded" });

      // 1. Sem "Início" na navbar desktop e mobile drawer
      const desktopNavHasInicio = await page
        .locator(".headerContent_categories .categoriesList.nav")
        .evaluateAll((els) =>
          els.some((el) =>
            Array.from(el.querySelectorAll("a, button")).some(
              (item) => (item.textContent || "").trim().toLowerCase() === "início"
            )
          )
        );
      expect(desktopNavHasInicio).toBe(false);

      const mobileNavHasInicio = await page
        .locator("#categories-content")
        .evaluate((el) =>
          Array.from(el.querySelectorAll("a, button")).some(
            (item) => (item.textContent || "").trim().toLowerCase() === "início"
          )
        );
      expect(mobileNavHasInicio).toBe(false);

      // 2. Deslize horizontal da barra superior avança slide 0 -> slide 1
      await page.waitForTimeout(1150);
      expect(
        await page
          .locator('.overlineModule__slide[data-overline-idx="1"]')
          .evaluate((el) => el.classList.contains("is-active"))
      ).toBe(true);

      // 3. Inspetor seleciona seção customizada. Como no Studio: iframe sandbox sem
      // allow-same-origin, e o inspetor só publica para window.parent (filtrado pela source).
      const studioPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      await studioPage.route("**/*", (r) =>
        r.request().url().startsWith("data:") || r.request().url() === "about:srcdoc"
          ? r.continue()
          : r.abort()
      );
      await studioPage.setContent(
        `<iframe id="f" sandbox="${PREVIEW_IFRAME_SANDBOX}" style="width:1440px;height:900px;border:0"></iframe>`
      );
      await studioPage.evaluate((studioHtml) => {
        (window as unknown as { __customMsgs: unknown[] }).__customMsgs = [];
        const f = document.getElementById("f") as HTMLIFrameElement;
        window.addEventListener("message", (e) => {
          if (e.source === f.contentWindow && e.data && e.data.type === "irb-studio:select") {
            (window as unknown as { __customMsgs: unknown[] }).__customMsgs.push(e.data);
          }
        });
        f.srcdoc = studioHtml;
      }, html);
      const customFrameHandle = await studioPage.waitForSelector("#f");
      let customFrame = await customFrameHandle.contentFrame();
      for (let i = 0; i < 50 && !(await customFrame?.$("#e2e-custom-box")); i++) {
        await studioPage.waitForTimeout(20);
        customFrame = await customFrameHandle.contentFrame();
      }
      if (!customFrame) throw new Error("iframe sem conteúdo");
      await customFrame.waitForLoadState("load");
      await customFrame.locator("#e2e-custom-box").click();
      await studioPage.waitForFunction(
        () => ((window as unknown as { __customMsgs?: Array<unknown> }).__customMsgs?.length ?? 0) > 0,
        undefined,
        { timeout: 5000 }
      );
      const customMsgs = await studioPage.evaluate(
        () =>
          (window as unknown as { __customMsgs: Array<{ targetId?: string; customSectionId?: string }> })
            .__customMsgs
      );
      expect(
        customMsgs.some((m) => m.targetId === "custom-section" && m.customSectionId === "custom-html-e2e")
      ).toBe(true);
      await studioPage.close();

      // 4. Rodapé LIME em 3 faixas
      expect(await page.locator(".footerContent--top").count()).toBe(1);
      expect(await page.locator(".footerContent--bottom").count()).toBe(1);
      expect(await page.locator(".footer-legal-info").count()).toBe(1);

      // 5. Muda para modo navegação, abre categoria com filtro lateral esquerdo, alterna 3/4 cols, testa mobile drawer e volta pelo logo
      await page.evaluate(() => window.postMessage({ type: "irb-studio:set-mode", inspectMode: false }, "*"));
      await page.waitForTimeout(60);

      const firstNavLink = page.locator(".headerContent_categories .categoriesList.nav .categoriesList__link a").first();
      await firstNavLink.click();
      await page.waitForSelector("#irb-view-category.active", { timeout: 5000 });

      const sidebarBox = await page.locator("#irb-cat-sidebar").boundingBox();
      const mainBox = await page.locator("#mainContent").boundingBox();
      expect(sidebarBox).not.toBeNull();
      expect(mainBox).not.toBeNull();
      expect((sidebarBox?.width ?? 0) > 180).toBe(true);
      expect((sidebarBox?.x ?? 9999) < (mainBox?.x ?? 0)).toBe(true);

      await page.locator('.js-changeGrid[data-grid-cols="4"]').click();
      expect(await page.locator("#irb-cat-grid").evaluate((el) => el.classList.contains("grid-cols-4"))).toBe(
        true
      );

      const beforeCount = parseInt((await page.locator("#irb-cat-count").textContent()) || "0", 10);

      await page.locator("#irb-filter-promo-only").check();
      await page.locator("#irb-apply-filters-btn").click();
      const promoCount = parseInt((await page.locator("#irb-cat-count").textContent()) || "0", 10);
      expect(promoCount).toBeGreaterThanOrEqual(1);
      expect(promoCount).toBeLessThan(beforeCount);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator("#irb-open-cat-filters").click();
      expect(await page.locator("#irb-cat-sidebar").evaluate((el) => el.classList.contains("open"))).toBe(
        true
      );
      await page.locator("#irb-cat-filter-close").click();

      await page.locator("#irb-go-home-logo").click();
      expect(await page.locator("#irb-view-home").evaluate((el) => el.classList.contains("active"))).toBe(
        true
      );
    } finally {
      await browser.close();
    }
  }, 30_000);

  it("muitas categorias: dropdown inteiro nas pontas e primeiros itens sempre visíveis, em qualquer layout", async () => {
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      for (const layout of ["layout-1", "layout-2", "layout-3"] as const) {
        const bp = buildHeuristicBlueprint(makeSampleExtracted());
        bp.theme.headerLayout = layout;
        const base = bp.sections.categories[0];
        bp.sections.categories = Array.from({ length: 14 }, (_, i) => ({
          ...base,
          label: `Categoria longa ${i + 1}`,
          children: [{ label: `Filha ${i + 1}`, href: "#" }],
        }));
        const html = compileStorefrontDocument(bp);
        const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        await page.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
        await page.setContent(html, { waitUntil: "load" });
        const items = page.locator(".headerContent_categories .categoriesList.nav > .categoriesList__item");
        await page.waitForFunction(() =>
          Array.from(document.querySelectorAll(".categoriesList.nav > .categoriesList__item")).some(
            (el) => (el as HTMLElement).hidden
          )
        );
        const state = await items.evaluateAll((els) =>
          els.map((el) => ({ hidden: (el as HTMLElement).hidden, top: (el as HTMLElement).getBoundingClientRect().top }))
        );
        // O 1º item nunca some; os escondidos são só o final da lista; os visíveis estão numa linha só
        expect(state[0].hidden).toBe(false);
        const firstHidden = state.findIndex((s) => s.hidden);
        expect(firstHidden).toBeGreaterThan(0);
        expect(state.slice(firstHidden).every((s) => s.hidden)).toBe(true);
        const visibleTops = new Set(state.filter((s) => !s.hidden).map((s) => Math.round(s.top)));
        expect(visibleTops.size).toBe(1);
        // 1º item visível dentro da tela (alinhamento centro não empurra para a esquerda)
        const firstBox = await items.nth(0).boundingBox();
        expect(firstBox && firstBox.x).toBeGreaterThanOrEqual(0);

        // Dropdown das pontas (primeiro e último visível) aparece inteiro, sem corte de ancestral
        for (const idx of [0, firstHidden - 1]) {
          await items.nth(idx).hover();
          await page.waitForTimeout(300);
          const sub = items.nth(idx).locator(".categoriesList--sub");
          const box = await sub.boundingBox();
          expect(box && box.width).toBeGreaterThan(300);
          const hit = await sub.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const pts = [
              [r.left + 4, r.top + r.height / 2],
              [r.right - 4, r.top + r.height / 2],
            ];
            return pts.map(([x, y]) => {
              const at = document.elementFromPoint(x, y);
              return Boolean(at && el.contains(at));
            });
          });
          expect(hit, `${layout} item ${idx}`).toEqual([true, true]);
        }

        // Abaixo de 1024px o ul é o drawer mobile: nada fica escondido
        await page.setViewportSize({ width: 800, height: 900 });
        await page.waitForFunction(() =>
          Array.from(document.querySelectorAll(".categoriesList.nav > .categoriesList__item")).every(
            (el) => !(el as HTMLElement).hidden
          )
        );
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }, 60_000);

  it("muitas categorias alinhadas à esquerda/direita: dropdown das pontas fica entre 8px e a largura da janela menos 8px", async () => {
    const browser = await chromium.launch(chromiumLaunchOptions());
    try {
      for (const layout of ["layout-2", "layout-3"] as const) {
        for (const align of ["flex-start", "flex-end"] as const) {
          const bp = buildHeuristicBlueprint(makeSampleExtracted());
          bp.theme.headerLayout = layout;
          const base = bp.sections.categories[0];
          // Rótulos curtos: o item é bem mais estreito que o dropdown de 360px
          bp.sections.categories = Array.from({ length: 30 }, (_, i) => ({
            ...base,
            label: `Item ${i + 1}`,
            children: [{ label: `Filha ${i + 1}`, href: "#" }],
          }));
          const home = bp.visualOverrides.header.home ?? LIME_HEADER_DEFAULTS.home;
          bp.visualOverrides.header.home = { ...home, categoryLink: { ...home.categoryLink, align } };
          const html = compileStorefrontDocument(bp);
          const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
          await page.route("**/*", (r) => (r.request().url().startsWith("data:") ? r.continue() : r.abort()));
          await page.setContent(html, { waitUntil: "load" });
          const items = page.locator(".headerContent_categories .categoriesList.nav > .categoriesList__item");
          await page.waitForFunction(() =>
            Array.from(document.querySelectorAll(".categoriesList.nav > .categoriesList__item")).some(
              (el) => (el as HTMLElement).hidden
            )
          );
          const hidden = await items.evaluateAll((els) => els.map((el) => (el as HTMLElement).hidden));
          const lastVisible = hidden.indexOf(true) - 1;
          const viewW = await page.evaluate(() => document.documentElement.clientWidth);
          for (const idx of [0, lastVisible]) {
            await items.nth(idx).hover();
            await page.waitForTimeout(300);
            const box = await items.nth(idx).locator(".categoriesList--sub").boundingBox();
            expect(box, `${layout} ${align} item ${idx}`).not.toBeNull();
            expect(box!.width).toBeGreaterThan(300);
            expect(box!.x, `${layout} ${align} item ${idx} left`).toBeGreaterThanOrEqual(8);
            expect(box!.x + box!.width, `${layout} ${align} item ${idx} right`).toBeLessThanOrEqual(viewW - 8);
          }
          await page.close();
        }
      }
    } finally {
      await browser.close();
    }
  }, 60_000);
});
