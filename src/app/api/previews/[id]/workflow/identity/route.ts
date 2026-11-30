import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { describeAiError } from "@/lib/ai/errors";
import { analyzeIdentity, MAX_AI_PHOTOS, storeFacts } from "@/lib/ai/identity-analyst";
import { getUserTextAi } from "@/lib/ai/providers";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { BrowserBusyError, limitAuthenticated, withBrowserSlot } from "@/lib/net/rate-limit";
import { applyCollected } from "@/lib/proposal/briefing";
import { carryOver, inventedPhrases } from "@/lib/proposal/identity";
import type { Voice } from "@/lib/proposal/schemas";
import { loadWorkflow, saveWorkflow, workflowView } from "@/lib/proposal/workflow";
import { captureStoreIdentity, fetchPhoto } from "@/lib/scraper/identity-extractor";
import { ExtractedStoreDataSchema } from "@/lib/types/blueprint";

export const runtime = "nodejs";
/** Até 7 páginas lidas em sequência + uma chamada de IA. */
export const maxDuration = 300;
const BUDGET_MS = 270_000;
const AI_TIMEOUT_MS = 60_000;

/** Preparação: captura a loja (só leitura); a IA preenche o briefing com evidência e propõe voz e classes de foto. SSE. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-identity");
  if (limited) return limited;
  const { id } = await ctx.params;
  const preview = await prisma.storePreview.findUnique({ where: { id } });
  if (!preview || !canAccessPreview(user, preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }

  const extracted = ExtractedStoreDataSchema.safeParse(preview.extractedData);
  const hints = {
    categorias: extracted.success ? extracted.data.categories.map((c) => c.href) : [],
    produtos: extracted.success ? extracted.data.products.map((p) => p.productUrl) : [],
  };

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send = (event: string, data: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };
      const signal = AbortSignal.any([req.signal, AbortSignal.timeout(BUDGET_MS)]);
      try {
        send("progress", { message: "Aguardando o navegador...", progress: 2 });
        const captured = await withBrowserSlot(
          () =>
            captureStoreIdentity(preview.sourceUrl, {
              hints,
              signal,
              onProgress: (message, f) => send("progress", { message, progress: Math.round(5 + f * 65) }),
            }),
          { signal, timeoutMs: 90_000 },
        );
        signal.throwIfAborted();

        // Relê depois da captura: o usuário pode ter salvo algo durante o minuto em que ela rodou
        let wf = await loadWorkflow(id);
        const identity = carryOver(wf.identity, captured);
        const gone = new Set(wf.voice ? inventedPhrases(wf.voice, identity) : []);
        const voice: Voice = {
          ...wf.voice,
          frases: (wf.voice?.frases ?? []).filter((f) => f.origem === "manual" || !gone.has(f.frase ?? "")),
        };
        wf = await saveWorkflow(id, wf, { identity, voice });

        // Quem executa paga: a IA é a do usuário da requisição
        const ai = await getUserTextAi(user.id);
        if (!ai) {
          send("warning", { message: "Sem IA configurada: preencha modelo de negócio e público, escolha as frases e classifique as fotos à mão, ou cadastre sua chave em Minha IA." });
        } else {
          send("progress", { message: `Lendo modelo de negócio, público, voz e fotos com a sua IA (${ai.provider})...`, progress: 78 });
          try {
            const targets = identity.fotos.filter((f) => !f.classe).slice(0, MAX_AI_PHOTOS);
            const [logo, ...files] = ai.supportsImageInput
              ? await Promise.all([
                  identity.logo ? fetchPhoto(identity.logo, 480, signal) : null,
                  ...targets.map((f) => fetchPhoto(f.url, 640, signal)),
                ])
              : [null];
            const photos = targets.flatMap((f, i) => (files[i] ? [{ url: f.url, data: files[i] }] : []));
            const result = await analyzeIdentity(
              ai,
              identity,
              { logo, photos },
              AbortSignal.any([signal, AbortSignal.timeout(AI_TIMEOUT_MS)]),
              storeFacts(identity, extracted.success ? extracted.data.products : [], preview.sourceUrl),
            );
            wf = await loadWorkflow(id);
            const classes = new Map(result.fotos.map((f) => [f.url, f]));
            const current = wf.identity ?? identity;
            const have = new Set((wf.voice?.frases ?? []).map((f) => f.frase?.trim().toLowerCase()));
            const nextId = Math.max(0, ...(wf.voice?.frases ?? []).map((f) => Number(f.id) || 0)) + 1;
            const novas = result.frases.filter((f) => !have.has(f.frase.trim().toLowerCase()));
            wf = await saveWorkflow(id, wf, {
              briefing: applyCollected(wf.briefing, result.coletado),
              identity: {
                ...current,
                desenhoMarca: current.desenhoMarca || result.desenhoMarca,
                // Classificação do usuário vale mais que a da IA
                fotos: current.fotos.map((f) => (f.classe ? f : { ...f, ...classes.get(f.url) })),
              },
              voice: {
                ...wf.voice,
                comoChamaCliente: wf.voice?.comoChamaCliente || result.comoChamaCliente,
                palavrasQueNuncaUsa: wf.voice?.palavrasQueNuncaUsa?.length ? wf.voice.palavrasQueNuncaUsa : result.palavrasQueNuncaUsa,
                frases: [
                  ...(wf.voice?.frases ?? []),
                  ...novas.map((f, i) => ({ id: nextId + i, frase: f.frase, fonte: f.fonte, origem: "site" as const })),
                ],
              },
            });
          } catch (err) {
            signal.throwIfAborted();
            // Só a mensagem fixa: o erro cru pode ecoar a chave
            const message = describeAiError(err);
            console.error(`[identidade] IA falhou (${ai.provider}): ${message}`);
            send("warning", { message: `A captura foi salva, mas a IA falhou: ${message}` });
          }
        }
        send("done", { ...workflowView(wf), progress: 100 });
      } catch (err) {
        console.error("[identidade] captura falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
        send("error", {
          message: req.signal.aborted
            ? "Captura cancelada."
            : err instanceof BrowserBusyError
              ? err.message
              : signal.aborted
                ? "A captura passou do tempo máximo. Tente novamente."
                : "Não foi possível abrir a loja. Confira se o site está no ar e tente de novo.",
        });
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
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
