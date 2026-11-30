import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { describeAiError } from "@/lib/ai/errors";
import { getUserTextAi } from "@/lib/ai/providers";
import { annotateReference, searchOutside, searchReferences, type StoreProfile } from "@/lib/ai/reference-scout";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { CAPTURES_DIR } from "@/lib/files/captures";
import { BrowserBusyError, limitAuthenticated, withBrowserSlot } from "@/lib/net/rate-limit";
import { captureOrder, hostOf, isUsableReference, MAX_INFORMED, mergeReferences, OUTSIDE, parseAdmired, TARGET_CAPTURES } from "@/lib/proposal/references";
import type { Reference, References } from "@/lib/proposal/schemas";
import { loadWorkflow, saveWorkflow, workflowView } from "@/lib/proposal/workflow";
import { captureReference, type ReferenceCapture } from "@/lib/scraper/reference-capture";
import { eventStreamResponse } from "@/lib/sse/eventStreamResponse";
import { ExtractedStoreDataSchema } from "@/lib/types/blueprint";

export const runtime = "nodejs";
export const maxDuration = 300;
const BUDGET_MS = 280_000;
const SEARCH_TIMEOUT_MS = 75_000;
const NOTES_TIMEOUT_MS = 60_000;
/** Depois disto não começa outra captura: sobra tempo para a IA ler as que já existem. */
const CAPTURE_DEADLINE_MS = 190_000;
/** Sem nenhuma de fora do segmento, as capturas param antes: sobra tempo para a segunda busca. */
const NO_OUTSIDE_DEADLINE_MS = 130_000;
const OUTSIDE_SEARCH_START_MS = 180_000;
const OUTSIDE_SEARCH_TIMEOUT_MS = 35_000;
const OUTSIDE_CAPTURE_DEADLINE_MS = 210_000;

/** `fora`: quem informou os links diz que são de fora do segmento da loja. */
const Body = z.object({ links: z.string().max(2000).optional(), fora: z.boolean().optional() });

/** Reduz a captura para a IA: largura pequena e altura limitada. */
async function shrink(publicPath: string): Promise<Buffer | null> {
  try {
    const buf = await fs.readFile(path.join(CAPTURES_DIR, path.basename(publicPath)));
    return await sharp(buf).resize({ width: 700, height: 4400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
  } catch {
    return null;
  }
}

/**
 * Referências. Com links (do briefing ou enviados agora), estuda exatamente esses sites.
 * Sem links, busca lojas parecidas na web com a IA do usuário. SSE.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-references");
  if (limited) return limited;
  const { id } = await ctx.params;
  const preview = await prisma.storePreview.findUnique({ where: { id } });
  if (!preview || !canAccessPreview(user, preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  const body = Body.safeParse((await req.json().catch(() => null)) ?? {});
  if (!body.success) return NextResponse.json({ error: "Links inválidos." }, { status: 400 });
  const wf = await loadWorkflow(id);
  if (!wf.identity) return NextResponse.json({ error: "Capture a identidade da loja antes das referências." }, { status: 409 });
  const identity = wf.identity;

  const append = Boolean(body.data.links?.trim());
  const admired = parseAdmired(append ? body.data.links : wf.briefing?.lojasAdmiradas, preview.sourceUrl);
  if (append && !admired.urls.length) return NextResponse.json({ error: "Nenhum link de loja ou site encontrado no texto." }, { status: 400 });
  // Quem executa paga: a IA é a do usuário da requisição
  const ai = await getUserTextAi(user.id);
  const extracted = ExtractedStoreDataSchema.safeParse(preview.extractedData);
  const products = extracted.success ? extracted.data.products : [];
  const prices = products.map((p) => p.price).filter((p) => p > 0);
  const faixaPreco = prices.length ? `R$ ${Math.min(...prices).toFixed(2)} a R$ ${Math.max(...prices).toFixed(2)}` : "sem preço visível";

  const profile: StoreProfile = { nome: preview.storeName, url: preview.sourceUrl, produtos: products.map((p) => p.title), faixaPreco, briefing: wf.briefing, identity, nomesAdmirados: admired.names };
  const informedType = append && body.data.fora ? OUTSIDE : "segmento";

  return eventStreamResponse(async (send) => {
    const started = Date.now();
    const elapsed = () => Date.now() - started;
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(BUDGET_MS)]);
    try {
      type Target = Pick<Reference, "nome" | "url" | "tipo" | "achada_em" | "origem"> & { url: string; tipo: string };
      let targets: Target[];
      if (admired.urls.length) {
        targets = admired.urls.map((url) => ({ nome: hostOf(url), url, tipo: informedType, achada_em: "link informado por quem gera a proposta", origem: "informada" }));
      } else if (!ai?.searchTools) {
        send("warning", {
          message: ai
            ? "A sua IA não faz busca na web. Informe links de lojas para usar como referência."
            : "Sem IA configurada não dá para buscar lojas parecidas. Cadastre sua chave em Minha IA ou informe links.",
        });
        send("done", { ...workflowView(wf), progress: 100 });
        return;
      } else {
        send("progress", { message: "Buscando lojas parecidas na web...", progress: 5 });
        const found = await searchReferences(
          ai,
          profile,
          AbortSignal.any([signal, AbortSignal.timeout(SEARCH_TIMEOUT_MS)]),
        ).catch((err: unknown) => {
          signal.throwIfAborted();
          const message = describeAiError(err);
          console.error(`[referencias] busca falhou (${ai.provider}): ${message}`);
          send("warning", { message: `A busca falhou: ${message}` });
          return [];
        });
        targets = found.map((f) => ({ nome: f.nome || hostOf(f.url), url: f.url, tipo: f.tipo, achada_em: f.achada_em, origem: "buscada" }));
        if (!targets.length) {
          send("warning", { message: "A busca não trouxe sites confirmados. Tente de novo ou informe links." });
          send("done", { ...workflowView(await loadWorkflow(id)), progress: 100 });
          return;
        }
      }

      const max = admired.urls.length ? MAX_INFORMED : TARGET_CAPTURES;
      const captures = new Map<string, ReferenceCapture>();
      const errors = new Map<string, string>();
      const searched = !admired.urls.length;
      const hasOutside = () => targets.some((t) => t.tipo === OUTSIDE && captures.has(t.url));

      const capture = async (t: Target) => {
        signal.throwIfAborted();
        const ratio = Math.min(1, (captures.size + errors.size) / max);
        send("progress", { message: `Abrindo ${t.nome}...`, progress: 20 + Math.round(45 * ratio) });
        try {
          const cap = await captureReference(t.url, id, { signal }).catch((err: unknown) => {
            signal.throwIfAborted();
            // Link escolhido por quem gera merece uma segunda chance (site lento, queda momentânea)
            if (t.origem !== "informada" || elapsed() > CAPTURE_DEADLINE_MS) throw err;
            return captureReference(t.url, id, { signal });
          });
          // Redirecionou para marketplace, rede social ou a própria loja: não serve
          if (!isUsableReference(cap.url, preview.sourceUrl)) throw new Error("redirecionou para outro site");
          captures.set(t.url, cap);
        } catch (err) {
          signal.throwIfAborted();
          const raw = err instanceof Error ? err.message : "";
          errors.set(t.url, /^(o site respondeu|a página veio|redirecionou)/.test(raw) ? raw : "não abriu");
        }
      };

      await withBrowserSlot(
        async () => {
          const queue = captureOrder(targets);
          for (let t = queue.shift(); t; t = queue.shift()) {
            const deadline = searched && !hasOutside() ? NO_OUTSIDE_DEADLINE_MS : CAPTURE_DEADLINE_MS;
            if (captures.size >= max || elapsed() > deadline) break;
            // Já há uma de fora: as lojas parecidas vêm antes das outras de fora
            if (t.tipo === OUTSIDE && hasOutside() && queue.some((q) => q.tipo !== OUTSIDE)) queue.push(t);
            else await capture(t);
          }
        },
        { signal, timeoutMs: 90_000 },
      );

      if (searched && ai?.searchTools && captures.size && !hasOutside()) {
        if (elapsed() < OUTSIDE_SEARCH_START_MS) {
          send("progress", { message: "Nenhum site de fora do segmento abriu. Buscando outros...", progress: 66 });
          try {
            const tried = targets.filter((t) => captures.has(t.url) || errors.has(t.url)).map((t) => hostOf(t.url));
            const found = await searchOutside(ai, profile, tried, AbortSignal.any([signal, AbortSignal.timeout(OUTSIDE_SEARCH_TIMEOUT_MS)]));
            const extra = found.map((f): Target => ({ nome: f.nome || hostOf(f.url), url: f.url, tipo: f.tipo, achada_em: f.achada_em, origem: "buscada" }));
            const hosts = new Set(extra.map((t) => hostOf(t.url)));
            targets = [...targets.filter((t) => !hosts.has(hostOf(t.url))), ...extra];
            if (extra.length) {
              await withBrowserSlot(
                async () => {
                  for (const t of extra) {
                    if (hasOutside() || elapsed() > OUTSIDE_CAPTURE_DEADLINE_MS) break;
                    await capture(t);
                  }
                },
                { signal, timeoutMs: 20_000 },
              );
            }
          } catch (err) {
            // A segunda busca é um reforço: se falhar, o que já foi capturado continua valendo
            signal.throwIfAborted();
            console.error(`[referencias] busca de fora do segmento falhou (${ai.provider}): ${describeAiError(err)}`);
          }
        }
        if (!hasOutside()) {
          send("warning", {
            message: "Nenhum site de fora do segmento abriu. Inclua um link na etapa Referências e marque que ele é de fora do segmento.",
          });
        }
      }
      const reason = (t: Target) =>
        captures.has(t.url)
          ? undefined
          : (errors.get(t.url) ?? (captures.size >= max || (t.tipo === OUTSIDE && hasOutside()) ? "não foi aberto: já havia páginas suficientes" : "não deu tempo de abrir"));

      send("progress", { message: ai ? "Lendo os blocos e as ideias de visual de cada site..." : "Organizando as capturas...", progress: 72 });
      const picked = targets.filter((t) => captures.has(t.url) || t.origem === "informada");
      let aiError = "";
      // Termina antes do limite da rota: leitura que não coube não pode perder as capturas
      const notesMs = Math.max(5_000, Math.min(NOTES_TIMEOUT_MS, BUDGET_MS - elapsed() - 8_000));
      const referencias: Reference[] = await Promise.all(
        picked.map(async (t): Promise<Reference> => {
          const cap = captures.get(t.url);
          const base: Reference = { ...t, capturas: cap?.capturas ?? [], pagina_inteira: Boolean(cap), blocos: [], mecanismos: [], ideias: [], erro: reason(t) };
          if (!cap || !ai) return base;
          try {
            const images = ai.supportsImageInput ? (await Promise.all(cap.capturas.map(shrink))).filter((b) => b !== null) : [];
            return { ...base, ...(await annotateReference(ai, cap, images, wf.briefing, AbortSignal.any([signal, AbortSignal.timeout(notesMs)]))) };
          } catch (err) {
            signal.throwIfAborted();
            aiError = describeAiError(err);
            return base;
          }
        }),
      );
      if (aiError) {
        console.error(`[referencias] leitura falhou (${ai?.provider}): ${aiError}`);
        send("warning", { message: `Nem todas as capturas foram lidas pela IA: ${aiError}` });
      }
      const blocked = picked.filter((t) => !captures.has(t.url));
      if (blocked.length) send("warning", { message: `Não abriu: ${blocked.map((t) => `${t.nome} (${reason(t)})`).join(", ")}` });

      const next: References = {
        perfil: { produto: products.slice(0, 5).map((p) => p.title).join("; "), faixaPreco, publico: wf.briefing?.publico, modeloNegocio: wf.briefing?.modeloNegocio },
        candidatas: targets.map((t) => ({ nome: t.nome, url: t.url, achada_em: t.achada_em, tipo: t.tipo, motivo: t.origem === "buscada" ? reason(t) : undefined })),
        referencias,
      };
      const latest = await loadWorkflow(id);
      if (!captures.size && latest.references?.referencias.length) {
        send("warning", { message: "Nenhum site novo abriu. As referências anteriores foram mantidas." });
        send("done", { ...workflowView(latest), progress: 100 });
        return;
      }
      const saved = await saveWorkflow(id, latest, { references: mergeReferences(latest.references, next, append) });
      send("done", { ...workflowView(saved), progress: 100 });
    } catch (err) {
      console.error("[referencias] falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      send("error", {
        message: req.signal.aborted
          ? "Busca cancelada."
          : err instanceof BrowserBusyError
            ? err.message
            : signal.aborted
              ? "A busca de referências passou do tempo máximo. Tente novamente."
              : "Não foi possível montar as referências. Tente de novo.",
      });
    }
  });
}
