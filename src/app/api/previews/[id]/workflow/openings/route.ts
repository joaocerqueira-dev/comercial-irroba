import { NextRequest, NextResponse } from "next/server";
import { buildHeuristicBlueprint } from "@/lib/ai/architect";
import { describeAiError } from "@/lib/ai/errors";
import { writeOpenings, type OpeningsPromptContext, type PreviousOpenings } from "@/lib/ai/opening-writer";
import { getUserTextAi } from "@/lib/ai/providers";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { deleteOpeningCaptures, openingCapturePrefix } from "@/lib/files/captures";
import { compileOpeningPreview } from "@/lib/irroba-blocks/compiler";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { getPreviewWithBlueprint } from "@/lib/previews/repository";
import { captureOpenings } from "@/lib/proposal/opening-captures";
import { checkOpeningOptions, openingsContext, parseOpenings, withPlanTheme, type ParsedOpenings } from "@/lib/proposal/openings";
import { planHash } from "@/lib/proposal/plan-draft";
import type { Openings } from "@/lib/proposal/schemas";
import { isReached } from "@/lib/proposal/stages";
import { DEFAULT_TASTE, loadTaste } from "@/lib/proposal/taste";
import { loadWorkflow, saveWorkflow, workflowView } from "@/lib/proposal/workflow";
import { prisma } from "@/lib/db";
import { captureHtml } from "@/lib/scraper/html-capture";
import { eventStreamResponse } from "@/lib/sse/eventStreamResponse";
import { ExtractedStoreDataSchema } from "@/lib/types/blueprint";

export const runtime = "nodejs";
export const maxDuration = 300;
const BUDGET_MS = 280_000;
const ATTEMPT_MS = 120_000;
const MAX_ATTEMPTS = 2;
/** Tempo guardado para as 6 capturas depois da IA. */
const CAPTURE_RESERVE_MS = 60_000;
const MIN_ATTEMPT_MS = 20_000;
/** Mesmo com a IA lenta, as capturas têm ao menos isto antes de desistir delas. */
const MIN_CAPTURE_MS = 15_000;

/**
 * Três aberturas pela IA do usuário (uma chamada, mais uma se a trava barrar), depois as
 * seis capturas (3 × 1440 e 390) em sequência numa só vaga do navegador. SSE.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-openings");
  if (limited) return limited;
  const { id } = await ctx.params;
  const lookup = await getPreviewWithBlueprint({ id });
  if (lookup.status === "not_found" || !canAccessPreview(user, lookup.preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  const wf = await loadWorkflow(id);
  const plan = wf.plan;
  if (!isReached(wf.stage, "aberturas") || !plan) {
    return NextResponse.json({ error: "Aprove o plano antes de gerar as aberturas." }, { status: 409 });
  }
  const extracted = ExtractedStoreDataSchema.safeParse(lookup.preview.extractedData);
  const products = extracted.success ? extracted.data.products : [];
  const octx = openingsContext(wf, products.map((p) => p.imageUrl));
  if (!octx) return NextResponse.json({ error: "O primeiro bloco do plano precisa ser a abertura: html ou banner." }, { status: 409 });
  // Sem blueprint salvo, a prévia usa o montado da extração (cabeçalho, tarja e cores da loja)
  const bp = lookup.status === "ok" ? lookup.blueprint : extracted.success ? buildHeuristicBlueprint(extracted.data) : null;
  if (!bp) return NextResponse.json({ error: "A captura da loja não está disponível para montar as aberturas." }, { status: 409 });
  // Quem executa paga: a IA é a do usuário da requisição
  const ai = await getUserTextAi(user.id);
  if (!ai) return NextResponse.json({ error: "Configure sua IA em Minha IA para gerar as aberturas." }, { status: 400 });

  return eventStreamResponse(async (send) => {
    const started = Date.now();
    const generatedAt = new Date(started).toISOString();
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(BUDGET_MS)]);
    try {
      const taste = await loadTaste(prisma).catch(() => DEFAULT_TASTE);
      const promptCtx: OpeningsPromptContext = {
        loja: wf.storeName,
        tipo: octx.tipo,
        prefix: octx.prefix,
        plan,
        ids: octx.ids,
        identity: wf.identity,
        references: wf.references,
        productImages: products.map((p) => p.imageUrl),
        taste,
      };

      let best: ParsedOpenings | null = null;
      let bestErrors: string[] = [];
      let previous: PreviousOpenings | undefined;
      let aiError = "";
      // Como terminou a última resposta lida: cortada por tamanho ou fora do formato
      let lastProblem: "cortada" | "formato" | null = null;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const remaining = BUDGET_MS - (Date.now() - started) - CAPTURE_RESERVE_MS;
        if (remaining < MIN_ATTEMPT_MS) break;
        send("progress", {
          message:
            attempt === 1
              ? "Desenhando as três aberturas..."
              : previous?.cortada
                ? `A resposta veio longa demais e foi cortada, pedindo uma mais curta (${attempt}/${MAX_ATTEMPTS})...`
                : `A trava barrou ${previous?.erros.length ?? 0} ponto(s), refazendo (${attempt}/${MAX_ATTEMPTS})...`,
          progress: 10 + (attempt - 1) * 30,
        });
        let answer;
        try {
          answer = await writeOpenings(ai, promptCtx, AbortSignal.any([signal, AbortSignal.timeout(Math.min(ATTEMPT_MS, remaining))]), previous);
        } catch (err) {
          signal.throwIfAborted();
          aiError = describeAiError(err);
          console.error(`[aberturas] IA falhou (${ai.provider}): ${aiError}`);
          break;
        }
        const parsed = parseOpenings(answer.data, octx);
        if (!parsed.opcoes.length) {
          lastProblem = answer.cortada ? "cortada" : "formato";
          previous = {
            opcoes: [],
            erros: [answer.cortada ? "a resposta passou do tamanho máximo e foi cortada antes de terminar" : "a resposta não veio no formato pedido (JSON das opções e, para HTML, os blocos <<<ABERTURA X>>>)"],
            cortada: answer.cortada,
          };
          continue;
        }
        lastProblem = null;
        const errs = [...parsed.recusados.map((r) => `id que não existe: ${r}`), ...checkOpeningOptions(parsed.opcoes).erros];
        best = parsed;
        bestErrors = errs;
        if (!errs.length) break;
        previous = {
          opcoes: parsed.opcoes.map(({ id: oid, referencia, eixo, composicao, titulo }) => ({ id: oid, referencia, eixo, composicao, titulo })),
          erros: errs,
          cortada: answer.cortada,
        };
      }
      if (!best) {
        send("error", {
          message:
            aiError ||
            (lastProblem === "cortada"
              ? "A resposta da IA ficou longa demais e foi cortada antes de terminar as aberturas. Tente de novo; se continuar, use um modelo com resposta maior em Minha IA."
              : lastProblem === "formato"
                ? "A IA respondeu, mas fora do formato combinado, e as aberturas não puderam ser lidas. Tente de novo."
                : "A IA não devolveu as aberturas. Tente de novo."),
        });
        return;
      }
      const opcoes = best.opcoes;

      send("progress", { message: "Fotografando as aberturas no computador e no celular...", progress: 70 });
      const themed = withPlanTheme(bp, plan.tema);
      const stamp = started.toString(36);
      // Prazo próprio: o que sobrou do orçamento, deixando a gravação de fora. Quando acaba, as
      // aberturas já escritas pela IA são salvas sem as capturas que faltam; só o cancelamento descarta.
      const captureWarnings = await captureOpenings(opcoes, {
        userSignal: req.signal,
        deadlineMs: Math.max(MIN_CAPTURE_MS, BUDGET_MS - (Date.now() - started)),
        slotWaitMs: 60_000,
        capture: (o, captureSignal) => captureHtml(compileOpeningPreview(themed, o), `${openingCapturePrefix(id)}${stamp}-${o.id}`, { signal: captureSignal }),
      });
      for (const message of captureWarnings) send("warning", { message });

      const openings: Openings = { planHash: planHash(plan), geradasEm: generatedAt, opcoes };
      const latest = await loadWorkflow(id);
      // Aberturas novas: a escolha anterior deixa de valer
      const saved = await saveWorkflow(id, latest, { openings, ...(latest.plan ? { plan: { ...latest.plan, abertura_escolhida: undefined } } : {}) });
      // As capturas das aberturas anteriores ficariam órfãs no disco
      const fresh = new Set(opcoes.flatMap((o) => o.capturas));
      await deleteOpeningCaptures(id, latest.openings?.opcoes.flatMap((o) => o.capturas) ?? [], { keep: fresh }).catch((err: unknown) => {
        console.error("[aberturas] limpeza das capturas antigas falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      });
      if (bestErrors.length) send("warning", { message: `As aberturas foram salvas, mas a trava ainda barra: ${bestErrors.join("; ")}` });
      if (aiError) send("warning", { message: aiError });
      send("done", { ...workflowView(saved), progress: 100 });
    } catch (err) {
      console.error("[aberturas] falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      send("error", {
        message: req.signal.aborted
          ? "Geração cancelada."
          : signal.aborted
            ? "As aberturas passaram do tempo máximo. Tente novamente."
            : "Não foi possível gerar as aberturas. Tente de novo.",
      });
    }
  });
}
