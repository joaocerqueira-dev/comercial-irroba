import { normalizeStoreUrl } from "@/lib/format/inputs";
import { PREVIEW_STATUS } from "@/lib/previews/status";
import { NextRequest } from "next/server";
import { z } from "zod";
import { assertPublicHttpUrl, UnsafeUrlError } from "@/lib/net/safe-url";
import { prisma } from "@/lib/db";
import { extractStoreFromUrl } from "@/lib/scraper/store-extractor";
import { buildStoreBlueprint } from "@/lib/ai/architect";
import { getUserImageAi, getUserTextAi } from "@/lib/ai/providers";
import { buildImageRequestFromBlueprint, processAiImageRequest } from "@/lib/ai/image-studio";
import { buildExtractionWarning } from "@/lib/previews/extraction-warnings";
import { captureMobileStoreScreenshots } from "@/lib/scraper/mobile-screenshot";
import { BrowserBusyError, limitAuthenticated, withBrowserSlot } from "@/lib/net/rate-limit";
import { deletePreviewFiles } from "@/lib/previews/repository";
import { slugifyHostname } from "@/lib/previews/slug";
import { cleanupStalePreviewsThrottled } from "@/lib/previews/maintenance";
import { initialBriefing } from "@/lib/proposal/briefing";
import { requireUser } from "@/lib/auth/guard";

export const runtime = "nodejs";
/** Orçamento total da geração (extração + IA + imagem). */
export const maxDuration = 300;
const GENERATION_BUDGET_MS = 270_000;
/** Espera máxima por uma vaga de navegador antes de desistir. */
const BROWSER_SLOT_WAIT_MS = 90_000;

const GenerateRequestSchema = z.object({
  url: z.string().min(4, "Informe a URL da loja").max(2048, "URL longa demais"),
  sellerWhatsapp: z.string().max(32, "WhatsApp inválido").optional(),
  /** Modo Proposta Lime: o que só quem gera sabe. O resto a IA coleta na loja. */
  lime: z
    .object({
      sentirEm5s: z.string().trim().min(3, "Diga o que a cliente precisa sentir em 5 segundos").max(2000),
      problemaReal: z.string().trim().min(3, "Diga qual é o problema real da loja").max(2000),
      lojasAdmiradas: z.string().trim().max(2000).optional(),
    })
    .optional(),
});

function formatFriendlyScrapeError(raw: string): string {
  const cleaned = raw.split(/\nCall log:/i)[0]?.split(/\n\s*at\s+/)[0]?.trim() || raw;
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND/i.test(cleaned)) {
    return "Não foi possível encontrar este domínio. Verifique se o endereço do site foi digitado corretamente.";
  }
  if (/ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_CONNECTION_TIMED_OUT|Timeout/i.test(cleaned)) {
    return "O site demorou demais para responder ou recusou a conexão. Tente novamente em instantes.";
  }
  if (/ERR_CERT_|SSL|TLS/i.test(cleaned)) {
    return "O site apresentou um erro de certificado de segurança (HTTPS/SSL).";
  }
  return "Não foi possível acessar a loja informada. Verifique a URL e tente novamente.";
}

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "generate");
  if (limited) return limited;

  // Best-effort, com throttle: remove gerações presas em "processing" (não bloqueia a resposta)
  void cleanupStalePreviewsThrottled();

  const body = await req.json().catch(() => null);
  const parsed = GenerateRequestSchema.safeParse(body);

  if (!parsed.success) {
    return new Response(
      JSON.stringify({ error: parsed.error.issues[0]?.message ?? "URL inválida" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const normalizedUrl = normalizeStoreUrl(parsed.data.url);
  if (!normalizedUrl) {
    return new Response(JSON.stringify({ error: "URL inválida. Ex: loja.com.br" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await assertPublicHttpUrl(normalizedUrl);
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof UnsafeUrlError ? err.message : "URL inválida" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const slug = slugifyHostname(normalizedUrl);
  const sellerWhatsapp = parsed.data.sellerWhatsapp?.replace(/\D/g, "") || null;

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: string, data: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      let recordId: string | null = null;
      // Aborta se o cliente cancelar (req.signal) ou se estourar o orçamento global
      const budget = AbortSignal.any([req.signal, AbortSignal.timeout(GENERATION_BUDGET_MS)]);
      let closed = false;
      const safeSend = (event: string, data: Record<string, unknown>) => {
        if (closed) return;
        try {
          sendEvent(event, data);
        } catch {
          closed = true;
        }
      };

      try {
        const initialRecord = await prisma.storePreview.create({
          data: {
            slug,
            sourceUrl: normalizedUrl,
            storeName: new URL(normalizedUrl).hostname.replace(/^www\./, ""),
            sellerWhatsapp,
            ownerId: user.id,
            legacyPublic: false,
            ...(parsed.data.lime ? { workflow: { create: { briefing: initialBriefing(parsed.data.lime) } } } : {}),
            status: PREVIEW_STATUS.processing,
          },
        });
        recordId = initialRecord.id;

        safeSend("progress", {
          step: "extract",
          message: "Analisando loja original, capturando screenshot e extraindo produtos...",
          progress: 25,
        });

        // Uma vaga de navegador cobre a extração e a captura mobile (sem aninhar com a arte IA).
        // As duas usam contextos independentes: rodam em paralelo e a mobile não atrasa a geração.
        const extracted = await withBrowserSlot(
          async () => {
            const mobileJob = captureMobileStoreScreenshots(normalizedUrl, slug, { signal: budget }).catch(
              () => null
            );
            let data: Awaited<ReturnType<typeof extractStoreFromUrl>>;
            try {
              data = await extractStoreFromUrl(normalizedUrl, slug, {
                signal: budget,
                onProgress: (p) =>
                  safeSend("progress", {
                    step: p.step,
                    message: p.message,
                    progress: Math.round(25 + p.fraction * 35),
                  }),
              });
            } finally {
              // Não libera a vaga com a captura mobile ainda rodando
              await mobileJob;
            }
            budget.throwIfAborted();
            // Falha na captura mobile não interrompe a geração
            const mobile = await mobileJob;
            if (mobile) {
              data.mobileScreenshotPath = mobile.mobileScreenshotPath;
              data.mobileFullScreenshotPath = mobile.mobileFullScreenshotPath;
            } else {
              console.warn(`[generate] Captura mobile indisponível para ${normalizedUrl}`);
            }
            return data;
          },
          { signal: budget, timeoutMs: BROWSER_SLOT_WAIT_MS }
        );
        budget.throwIfAborted();

        // Avisos do próprio extrator (ex.: loja bloqueou a leitura) vêm antes do genérico
        const extractorWarnings = extracted.extractionWarnings ?? [];
        const extractionWarning = buildExtractionWarning(extracted);
        const allWarnings = [...extractorWarnings, ...(extractionWarning ? [extractionWarning] : [])];
        if (allWarnings.length > 0) {
          extracted.extractionWarnings = allWarnings;
          console.warn(`[generate] Extração incompleta em ${normalizedUrl}: ${allWarnings.join(" ")}`);
          safeSend("warning", { message: allWarnings.join(" ") });
        }

        // Quem executa paga: a IA é a do usuário da requisição
        const ai = await getUserTextAi(user.id);
        safeSend("progress", {
          step: "architect",
          message: ai
            ? `Plataforma: ${extracted.detectedPlatform}. Analisando identidade visual com IA (${ai.provider})...`
            : `Plataforma: ${extracted.detectedPlatform}. Montando layout adaptado ao Tema LIME da Irroba...`,
          progress: 65,
        });

        const { blueprint, mode, modelUsed } = await buildStoreBlueprint(extracted, { signal: budget, ai });
        budget.throwIfAborted();

        // Banner faltante: gerado com a IA de imagem de quem gera; sem ela, fica o fallback atual
        const firstHero = blueprint.sections.heroSlides[0];
        const imageAi =
          !blueprint.sections.hero.imageUrl || (firstHero && !firstHero.imageUrl)
            ? await getUserImageAi(user.id)
            : null;
        if (imageAi) {
          safeSend("progress", {
            step: "media",
            message: "Gerando arte de banner em alta definição com IA para completar o preview...",
            progress: 82,
          });
          try {
            const generatedHero = await processAiImageRequest(
              buildImageRequestFromBlueprint(blueprint, {
                previewId: initialRecord.id,
                prompt: `Banner principal sofisticado de lançamento para ${blueprint.brand.name} (${blueprint.brand.niche})`,
                mode: "generate",
                aspectRatio: "16:9",
                sourceStoreUrl: normalizedUrl,
                slotLabel: blueprint.sections.hero.headline,
              }),
              { signal: budget, imageAi, textAi: ai }
            );
            blueprint.sections.hero.imageUrl = generatedHero.imageUrl;
            if (firstHero) {
              firstHero.imageUrl = generatedHero.imageUrl;
              firstHero.mode = "artwork";
            }
          } catch {
            // Keep existing fallback cleanly
          }
        }

        safeSend("progress", {
          step: "compile",
          message:
            mode === "ai"
              ? `Identidade visual refinada (${modelUsed}). Compilando blocos Irroba...`
              : "Compilando preview interativo e blocos low-code (SunEditor + LIME)...",
          progress: 90,
        });

        budget.throwIfAborted();

        const updated = await prisma.storePreview.update({
          where: { id: initialRecord.id },
          data: {
            storeName: blueprint.brand.name,
            detectedPlatform: extracted.detectedPlatform,
            generationMode: mode,
            aiProvider: ai?.provider ?? null,
            aiModel: modelUsed ?? null,
            status: PREVIEW_STATUS.ready,
            screenshotPath: extracted.screenshotPath ?? null,
            extractedData: extracted as object,
            blueprint: blueprint as object,
          },
        });

        safeSend("done", {
          id: updated.id,
          slug: updated.slug,
          storeName: updated.storeName,
          detectedPlatform: updated.detectedPlatform,
          generationMode: updated.generationMode,
          lime: Boolean(parsed.data.lime),
          warnings: extracted.extractionWarnings ?? [],
          progress: 100,
        });
      } catch (err) {
        const rawMessage = err instanceof Error ? err.message : "Falha inesperada ao analisar a loja";
        const friendlyMessage = req.signal.aborted
          ? "Geração cancelada."
          : err instanceof BrowserBusyError
            ? err.message
            : budget.aborted
            ? "A geração passou do tempo máximo. Tente novamente."
            : formatFriendlyScrapeError(rawMessage);
        console.error("[generate] Erro ao analisar loja:", rawMessage);
        if (recordId) {
          await prisma.storePreview
            .delete({ where: { id: recordId } })
            .catch(() => undefined);
          // Screenshots, espelhos e arte IA já gravados desta tentativa (mesma limpeza do DELETE)
          await deletePreviewFiles({ id: recordId, slug }).catch((cleanupErr) => {
            console.error("[generate] Falha ao limpar arquivos da geração:", cleanupErr);
            return 0;
          });
        }
        safeSend("error", { message: friendlyMessage });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          // stream já fechado pelo cliente
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
