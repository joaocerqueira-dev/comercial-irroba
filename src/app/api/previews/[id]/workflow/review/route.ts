import { NextRequest, NextResponse } from "next/server";
import { describeAiError } from "@/lib/ai/errors";
import { getUserTextAi } from "@/lib/ai/providers";
import { writeReview, type PreviousReview, type ReviewPromptContext } from "@/lib/ai/review-writer";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { deleteReviewCaptures, reviewCapturePrefix } from "@/lib/files/captures";
import { shrinkCapture } from "@/lib/files/shrink";
import { compileHomeCapture } from "@/lib/irroba-blocks/compiler";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { getPreviewWithBlueprint } from "@/lib/previews/repository";
import { checkHomeStage } from "@/lib/proposal/home";
import { captureSequence } from "@/lib/proposal/opening-captures";
import { homeDocumentHash, parseReview, planSectionsInHome, recentHomes, reviewIds, reviewSections, type ParsedReview, type RecentHome } from "@/lib/proposal/review";
import type { Review } from "@/lib/proposal/schemas";
import { isReached } from "@/lib/proposal/stages";
import { DEFAULT_TASTE, loadTaste } from "@/lib/proposal/taste";
import { loadWorkflow, saveWorkflow, workflowView } from "@/lib/proposal/workflow";
import { captureHtml } from "@/lib/scraper/html-capture";
import { eventStreamResponse } from "@/lib/sse/eventStreamResponse";

export const runtime = "nodejs";
export const maxDuration = 300;
const BUDGET_MS = 280_000;
/** Prazo das 5 fotos (home em 1440 e 390, até 3 anteriores em 1440), com a espera pela vaga. */
const CAPTURE_MS = 100_000;
const SLOT_WAIT_MS = 60_000;
const ATTEMPT_MS = 120_000;
const MAX_ATTEMPTS = 2;
const MIN_ATTEMPT_MS = 15_000;
/** Imagens para a IA: largura e corte no topo. */
const IMAGE_WIDTH = 700;
const IMAGE_CROP = 3_000;
const MAX_IMAGES = 7;

type Shot = { kind: "home" } | { kind: "anterior"; home: RecentHome };

/**
 * Conferência da home: fotografa a home (sempre a partir do blueprint, com arquivos desta
 * proposta) e as últimas propostas de todos os usuários, junta as referências já capturadas
 * e pede à IA do usuário a revisão só com ids. Grava em `review`, nunca no blueprint. SSE.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-review");
  if (limited) return limited;
  const { id } = await ctx.params;
  const lookup = await getPreviewWithBlueprint({ id });
  if (lookup.status === "not_found" || !canAccessPreview(user, lookup.preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  const wf = await loadWorkflow(id);
  const plan = wf.plan;
  const bp = wf.blueprint;
  if (!isReached(wf.stage, "conferencia") || !plan || !bp?.proposalPlanHash || checkHomeStage(wf).erros.length) {
    return NextResponse.json({ error: "Aprove a home antes da conferência." }, { status: 409 });
  }
  // Quem executa paga: a IA é a do usuário da requisição
  const ai = await getUserTextAi(user.id);
  if (!ai) return NextResponse.json({ error: "Configure sua IA em Minha IA para fazer a conferência." }, { status: 400 });

  return eventStreamResponse(async (send) => {
    const started = Date.now();
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(BUDGET_MS)]);
    const remaining = () => BUDGET_MS - (Date.now() - started) - 5_000;
    const avisos: string[] = [];
    let homeShots: string[] = [];
    const previousShots = new Map<string, string>();
    let reviewSaved = false;
    // Capturas de uma conferência que não foi gravada ficariam órfãs no disco
    const dropFresh = () =>
      deleteReviewCaptures(id, [...homeShots, ...previousShots.values()]).catch((err: unknown) => {
        console.error("[conferência] limpeza das capturas falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
        return 0;
      });
    try {
      const [taste, anteriores] = await Promise.all([loadTaste(prisma).catch(() => DEFAULT_TASTE), recentHomes(prisma, id, 3)]);

      // 1. Capturas: tudo numa vaga só, em sequência, com prazo próprio
      send("progress", { message: "Fotografando a home e as propostas anteriores...", progress: 10 });
      const stamp = started.toString(36);
      const base = `${reviewCapturePrefix(id)}${stamp}`;
      const shots: Shot[] = [{ kind: "home" }, ...anteriores.map((home): Shot => ({ kind: "anterior", home }))];
      const captured = await captureSequence(shots, {
        userSignal: req.signal,
        deadlineMs: CAPTURE_MS,
        slotWaitMs: SLOT_WAIT_MS,
        label: "conferência",
        capture: async (shot, captureSignal) => {
          if (shot.kind === "home") homeShots = await captureHtml(compileHomeCapture(bp), `${base}-home`, { signal: captureSignal });
          else {
            const [file] = await captureHtml(compileHomeCapture(shot.home.blueprint, { footer: false }), `${base}-${shot.home.id}`, { signal: captureSignal, views: ["1440"] });
            if (file) previousShots.set(shot.home.id, file);
          }
        },
      });
      avisos.push(...captured.avisos);
      if (captured.expirou) avisos.push("As capturas passaram do tempo: a IA conferiu sem as imagens que faltaram. Confira de novo para ter as fotos.");
      else if (captured.pendentes.length && !captured.avisos.length) avisos.push("Alguma captura falhou: a IA conferiu sem ela.");
      if (!anteriores.length) avisos.push("Nenhuma proposta anterior com home montada para comparar.");

      // Referências não são recapturadas: vale a captura em 1440 já gravada
      const refCaptures = (wf.references?.referencias ?? []).flatMap((r, i) => {
        const captura = r.capturas.find((c) => /1440/.test(c)) ?? r.capturas[0];
        return captura ? [{ id: `R${i + 1}`, captura, nome: r.nome, abertura: r.blocos[0]?.composicao }] : [];
      });
      const capturas: Review["capturas"] = {
        home: homeShots,
        anteriores: anteriores.flatMap((a) => (previousShots.has(a.id) ? [{ id: a.id, data: a.data, captura: previousShots.get(a.id)! }] : [])),
        referencias: refCaptures.map(({ id: rid, captura }) => ({ id: rid, captura })),
      };

      // Imagens reduzidas e cortadas no topo, só para quem lê imagem
      const images: Buffer[] = [];
      const labels: string[] = [];
      /** H* cuja imagem foi anexada, com o número dela. */
      const previousImage = new Map<string, number>();
      if (ai.supportsImageInput) {
        const wanted: Array<[string, string, string?]> = [
          ...(homeShots[0] ? [[homeShots[0], "esta proposta, no computador"] as [string, string]] : []),
          ...(homeShots[1] ? [[homeShots[1], "esta proposta, no celular"] as [string, string]] : []),
          ...capturas.anteriores.map((a): [string, string, string] => [a.captura, `proposta anterior ${a.id}, no computador`, a.id]),
          ...capturas.referencias.map((r): [string, string] => [r.captura, `referência ${r.id}, no computador`]),
        ].slice(0, MAX_IMAGES);
        for (const [file, label, previousId] of wanted) {
          const img = await shrinkCapture(file, { width: IMAGE_WIDTH, maxHeight: IMAGE_CROP, crop: true });
          if (img) {
            images.push(img);
            labels.push(label);
            if (previousId) previousImage.set(previousId, labels.length);
          }
        }
      }
      // A IA só recebe a anterior que ela tem como olhar: a imagem ou, sem ela, a estrutura (sem textos nem nome)
      const anterioresCtx: ReviewPromptContext["anteriores"] = capturas.anteriores.flatMap(({ id: hid, data }): ReviewPromptContext["anteriores"] => {
        const imagem = previousImage.get(hid);
        if (imagem) return [{ id: hid, data, imagem }];
        const estrutura = anteriores.find((a) => a.id === hid)?.estrutura ?? [];
        return estrutura.length ? [{ id: hid, data, estrutura }] : [];
      });
      const ids = reviewIds(bp, capturas, anterioresCtx.map((a) => a.id));
      const visual = labels.some((l) => l.startsWith("esta proposta"));
      if (!ai.supportsImageInput) avisos.push("Sua IA não lê imagens: a conferência foi feita só pela estrutura e pelos textos.");
      else if (!visual) avisos.push("Sem a captura da home: a IA conferiu só pela estrutura e pelos textos.");

      // 2. IA: até 2 tentativas; a segunda só se faltar seção ou não vier JSON
      const promptCtx: ReviewPromptContext = {
        loja: wf.storeName,
        plan,
        secoes: reviewSections(bp, plan),
        anteriores: anterioresCtx,
        referencias: refCaptures.map(({ id: rid, nome, abertura }) => ({ id: rid, nome, abertura })),
        history: wf.history,
        taste,
        imagens: labels,
      };
      const required = planSectionsInHome(plan, bp);
      const covered = (p: ParsedReview) => {
        const tested = new Set(p.review.logoTrocado.map((t) => t.secao));
        return required.filter((s) => tested.has(s)).length;
      };
      let best: ParsedReview | null = null;
      let previous: PreviousReview | undefined;
      let aiError = "";
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        if (remaining() < MIN_ATTEMPT_MS) break;
        send("progress", {
          message: attempt === 1 ? "A IA está conferindo a home..." : `Faltou parte da conferência, refazendo (${attempt}/${MAX_ATTEMPTS})...`,
          progress: 50 + (attempt - 1) * 20,
        });
        let raw: Record<string, unknown> | null;
        try {
          raw = await writeReview(ai, promptCtx, images, AbortSignal.any([signal, AbortSignal.timeout(Math.min(ATTEMPT_MS, remaining()))]), previous);
        } catch (err) {
          signal.throwIfAborted();
          aiError = describeAiError(err);
          console.error(`[conferência] IA falhou (${ai.provider}): ${aiError}`);
          break;
        }
        if (!raw) {
          previous = { erros: ["a resposta não veio em JSON no formato pedido"] };
          continue;
        }
        const parsed = parseReview(raw, ids);
        // Fica a tentativa que cobre mais seções no teste do logo (no empate, a mais nova)
        if (!best || covered(parsed) >= covered(best)) best = parsed;
        const tested = new Set(parsed.review.logoTrocado.map((t) => t.secao));
        const missing = required.filter((s) => !tested.has(s));
        if (!missing.length) break;
        previous = { erros: [`faltou o teste do logo trocado nas seções: ${missing.join(", ")}`] };
      }
      if (!best) {
        await dropFresh();
        send("error", { message: aiError || "A IA não devolveu a conferência. Tente de novo." });
        return;
      }
      if (best.recusados.length) avisos.push(`A IA citou o que não existe e foi descartado: ${[...new Set(best.recusados)].slice(0, 5).join(", ")}`);

      const latest = await loadWorkflow(id);
      // A conferência vale para a home do início: se ela foi montada de novo, nada é gravado
      if (latest.blueprint?.proposalPlanHash !== bp.proposalPlanHash) {
        await dropFresh();
        send("error", { message: "A home foi montada de novo durante a conferência; confira de novo." });
        return;
      }
      const review: Review = {
        homeStamp: bp.proposalPlanHash!,
        homeHash: homeDocumentHash(bp),
        geradaEm: new Date(started).toISOString(),
        visual,
        capturas,
        ...best.review,
        avisos,
      };
      const saved = await saveWorkflow(id, latest, { review });
      reviewSaved = true;
      // As capturas da conferência anterior ficariam órfãs no disco
      const fresh = new Set([...capturas.home, ...capturas.anteriores.map((a) => a.captura)]);
      const old = latest.review ? [...latest.review.capturas.home, ...latest.review.capturas.anteriores.map((a) => a.captura)] : [];
      await deleteReviewCaptures(id, old, { keep: fresh }).catch((err: unknown) => {
        console.error("[conferência] limpeza das capturas antigas falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      });
      for (const message of avisos) send("warning", { message });
      if (aiError) send("warning", { message: aiError });
      send("done", { ...workflowView(saved), progress: 100 });
    } catch (err) {
      console.error("[conferência] falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      // As da conferência gravada ficam: são as que a tela mostra
      if (!reviewSaved) await dropFresh();
      send("error", {
        message: req.signal.aborted
          ? "Conferência cancelada."
          : signal.aborted
            ? "A conferência passou do tempo máximo. Tente novamente."
            : "Não foi possível fazer a conferência. Tente de novo.",
      });
    }
  });
}
