import { NextRequest, NextResponse } from "next/server";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { describeAiError } from "@/lib/ai/errors";
import { contentBlocks, writeHomeContent, writeHomeHtml, type HomePromptContext, type PreviousHtml } from "@/lib/ai/home-writer";
import { getUserTextAi } from "@/lib/ai/providers";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { getPreviewWithBlueprint, saveBlueprint } from "@/lib/previews/repository";
import { buildHomeBlueprint, homeStamp, prepareHomeHtml, type HomeContents } from "@/lib/proposal/home";
import { openingImages } from "@/lib/proposal/openings";
import { resolveContext } from "@/lib/proposal/plan-draft";
import type { PlanBlock } from "@/lib/proposal/schemas";
import { isReached } from "@/lib/proposal/stages";
import { DEFAULT_TASTE, loadTaste } from "@/lib/proposal/taste";
import { loadWorkflow, saveWorkflow, workflowView, type Workflow } from "@/lib/proposal/workflow";
import { eventStreamResponse } from "@/lib/sse/eventStreamResponse";
import { ExtractedStoreDataSchema } from "@/lib/types/blueprint";

export const runtime = "nodejs";
export const maxDuration = 300;
const BUDGET_MS = 240_000;
const ATTEMPT_MS = 90_000;
const MIN_ATTEMPT_MS = 20_000;
/** Blocos HTML escritos ao mesmo tempo. */
const HTML_PARALLEL = 2;

/** Plano, abertura escolhida ou aberturas (planHash, geração) diferentes do início da montagem. */
function changedDuringBuild(start: Workflow, latest: Workflow): boolean {
  if (!start.plan || !latest.plan) return true;
  return (
    homeStamp(start.plan, start.openings) !== homeStamp(latest.plan, latest.openings) ||
    start.openings?.planHash !== latest.openings?.planHash ||
    start.openings?.geradasEm !== latest.openings?.geradasEm
  );
}

/**
 * Monta a home a partir do plano e da abertura escolhida: uma chamada de conteúdo (produtos,
 * fotos e botões) e uma por bloco HTML que não seja a abertura. Substitui a página inicial do
 * preview (marca, logo, produtos, categorias e rodapé ficam). Sem navegador. SSE.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-home");
  if (limited) return limited;
  const { id } = await ctx.params;
  const lookup = await getPreviewWithBlueprint({ id });
  if (lookup.status === "not_found" || !canAccessPreview(user, lookup.preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  const wf = await loadWorkflow(id);
  const plan = wf.plan;
  if (!isReached(wf.stage, "home") || !plan || !wf.openings?.escolhida) {
    return NextResponse.json({ error: "Aprove a abertura antes de montar a home." }, { status: 409 });
  }
  const extracted = ExtractedStoreDataSchema.safeParse(lookup.preview.extractedData);
  const base = lookup.status === "ok" ? lookup.blueprint : extracted.success ? buildHeuristicBlueprint(extracted.data) : null;
  if (!base) return NextResponse.json({ error: "A captura da loja não está disponível para montar a home." }, { status: 409 });
  // Quem executa paga: a IA é a do usuário da requisição
  const ai = await getUserTextAi(user.id);
  if (!ai) return NextResponse.json({ error: "Configure sua IA em Minha IA para montar a home." }, { status: 400 });

  return eventStreamResponse(async (send) => {
    const started = Date.now();
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(BUDGET_MS)]);
    const remaining = () => BUDGET_MS - (Date.now() - started) - 10_000;
    const attemptSignal = () => AbortSignal.any([signal, AbortSignal.timeout(Math.max(1_000, Math.min(ATTEMPT_MS, remaining())))]);
    const avisos: string[] = [];
    let aiError = "";
    const failed = (where: string, err: unknown) => {
      signal.throwIfAborted();
      aiError = describeAiError(err);
      console.error(`[home] ${where} falhou (${ai.provider}): ${aiError}`);
    };
    try {
      const taste = await loadTaste(prisma).catch(() => DEFAULT_TASTE);
      const { prefix, ids } = resolveContext(wf);
      const images = openingImages(wf.identity, base.products.flatMap((p) => [p.imageUrl, ...p.images]));
      const promptCtx: HomePromptContext = {
        loja: wf.storeName,
        prefix,
        plan,
        ids,
        identity: wf.identity,
        products: base.products.filter((p) => p.visible !== false).map((p) => ({ id: p.id, title: p.title, category: p.category, price: p.price })),
        images: [...images],
        taste,
      };

      send("progress", { message: "Escolhendo produtos, fotos e escrevendo os blocos...", progress: 10 });
      const contentTask = async (): Promise<HomeContents> => {
        if (!contentBlocks(plan).length) return {};
        try {
          return await writeHomeContent(ai, promptCtx, attemptSignal());
        } catch (err) {
          failed("conteúdo", err);
          avisos.push("A IA não escolheu os produtos e as fotos; a home usa os primeiros da loja");
          return {};
        }
      };

      const htmlBlocks = plan.blocos.filter((b, i) => i > 0 && b.tipo === "html");
      const htmlOut = new Map<string, string>();
      const writeOne = async (block: PlanBlock) => {
        const name = block.id ?? "?";
        let previous: PreviousHtml | undefined;
        let cortada = false;
        for (let attempt = 1; attempt <= 2; attempt++) {
          if (remaining() < MIN_ATTEMPT_MS) break;
          let answer;
          try {
            answer = await writeHomeHtml(ai, promptCtx, block, attemptSignal(), previous);
          } catch (err) {
            failed(`bloco ${name}`, err);
            break;
          }
          cortada = answer.cortada;
          const { html, problemas } = prepareHomeHtml(answer.html, { prefix, images });
          if (html && !problemas.length && !cortada) {
            htmlOut.set(name, html);
            return;
          }
          if (attempt === 2 && html) {
            htmlOut.set(name, html);
            if (problemas.length) avisos.push(`Bloco ${name}: o sanitize ainda mexeu nele (${problemas.slice(0, 3).join("; ")})`);
            if (cortada) avisos.push(`Bloco ${name}: a resposta da IA foi cortada por tamanho; confira se o bloco ficou inteiro`);
            return;
          }
          previous = {
            problemas: [
              ...(cortada ? ["a resposta passou do tamanho máximo e foi cortada antes do fim"] : []),
              ...(html ? [] : ["a resposta não trouxe o HTML do bloco"]),
              ...problemas,
            ],
            cortada,
          };
        }
        avisos.push(
          cortada
            ? `O bloco ${name} saiu da home: a resposta da IA ficou longa demais e foi cortada; monte de novo`
            : `O bloco ${name} não ficou pronto e saiu da home; monte de novo`,
        );
      };
      const htmlTask = async () => {
        const queue = [...htmlBlocks];
        const worker = async () => {
          for (let b = queue.shift(); b; b = queue.shift()) await writeOne(b);
        };
        await Promise.all(Array.from({ length: Math.min(HTML_PARALLEL, queue.length) }, worker));
      };

      const [contents] = await Promise.all([contentTask(), htmlTask()]);
      for (const [blockId, html] of htmlOut) contents[blockId] = { ...contents[blockId], html };

      send("progress", { message: "Montando a home no preview...", progress: 80 });
      const latest = await loadWorkflow(id);
      // O conteúdo foi escrito a partir do plano e da abertura do início: se mudaram, nada é gravado
      if (!latest.plan || !latest.openings?.escolhida || changedDuringBuild(wf, latest)) {
        send("error", { message: "O plano mudou enquanto a home era montada; monte de novo." });
        return;
      }
      const built = buildHomeBlueprint(base, { plan: latest.plan, openings: latest.openings, identity: latest.identity, contents, prefix, montadaEm: new Date().toISOString() });
      avisos.push(...built.avisos);
      await saveBlueprint(id, built.blueprint);
      const saved = await saveWorkflow(id, { ...latest, blueprint: built.blueprint }, {});
      for (const message of avisos) send("warning", { message });
      if (aiError) send("warning", { message: aiError });
      send("done", { ...workflowView(saved), progress: 100 });
    } catch (err) {
      console.error("[home] falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      send("error", {
        message: req.signal.aborted
          ? "Montagem cancelada."
          : signal.aborted
            ? "A home passou do tempo máximo. Tente novamente."
            : "Não foi possível montar a home. Tente de novo.",
      });
    }
  });
}
