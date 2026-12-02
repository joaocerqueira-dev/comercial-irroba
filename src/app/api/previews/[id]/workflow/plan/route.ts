import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { describeAiError } from "@/lib/ai/errors";
import { isEmptyDraft, writePlan, type PlanPromptContext, type PreviousPlan } from "@/lib/ai/plan-writer";
import { getUserTextAi } from "@/lib/ai/providers";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { loadHistory } from "@/lib/proposal/history";
import { checkVoiceAndReferences, type CheckResult } from "@/lib/proposal/plan-check";
import { resolveContext, resolvePlan } from "@/lib/proposal/plan-draft";
import type { Plan } from "@/lib/proposal/schemas";
import { checkPlanStage, isReached } from "@/lib/proposal/stages";
import { DEFAULT_TASTE, loadTaste } from "@/lib/proposal/taste";
import { loadWorkflow, saveWorkflow, workflowView } from "@/lib/proposal/workflow";
import { eventStreamResponse } from "@/lib/sse/eventStreamResponse";

export const runtime = "nodejs";
export const maxDuration = 300;
const BUDGET_MS = 270_000;
const ATTEMPT_MS = 90_000;
const MAX_ATTEMPTS = 3;
/** Com menos que isto de orçamento, não vale começar outra chamada. */
const MIN_ATTEMPT_MS = 15_000;

/**
 * Plano da home pela IA do usuário. Cada resposta passa pela trava; se barrar, a IA refaz
 * com os problemas na mão (até 3 chamadas). O último plano fica gravado mesmo com erros. SSE.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-plan");
  if (limited) return limited;
  const { id } = await ctx.params;
  const preview = await prisma.storePreview.findUnique({ where: { id }, select: { id: true, ownerId: true } });
  if (!preview || !canAccessPreview(user, preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  const wf = await loadWorkflow(id);
  if (!isReached(wf.stage, "plano")) {
    return NextResponse.json({ error: "Aprove as referências antes de gerar o plano." }, { status: 409 });
  }
  // Quem executa paga: a IA é a do usuário da requisição
  const ai = await getUserTextAi(user.id);
  if (!ai) return NextResponse.json({ error: "Configure sua IA em Minha IA para gerar o plano." }, { status: 400 });

  return eventStreamResponse(async (send) => {
    const started = Date.now();
    const generatedAt = new Date(started);
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(BUDGET_MS)]);
    try {
      // Histórico até agora: é com ele que o plano novo é julgado (e gravado com este geradoEm)
      const { history, firstProject } = await loadHistory(prisma, id, generatedAt);
      const data = { ...wf, history, firstProject };
      const taste = await loadTaste(prisma).catch(() => DEFAULT_TASTE);
      const rctx = resolveContext(data);
      const promptCtx: PlanPromptContext = {
        loja: data.storeName,
        briefing: data.briefing,
        identity: data.identity,
        references: data.references,
        ids: rctx.ids,
        history,
        taste,
      };
      // O que não depende do plano (voz, referências, histórico) não se resolve refazendo o plano
      const fixed = new Set(checkVoiceAndReferences(data.voice, data.references).erros);
      const planErrors = (c: CheckResult) => c.erros.filter((e) => !fixed.has(e) && !e.startsWith("histórico de blocos vazio"));

      let best: { plan: Plan; check: CheckResult } | null = null;
      let previous: PreviousPlan | undefined;
      let aiError = "";
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const remaining = BUDGET_MS - (Date.now() - started);
        if (remaining < MIN_ATTEMPT_MS) break;
        send("progress", {
          message: attempt === 1 ? "Escrevendo a ideia central e os blocos..." : `A trava barrou ${previous?.erros.length ?? 0} ponto(s), refazendo (${attempt}/${MAX_ATTEMPTS})...`,
          progress: 10 + (attempt - 1) * 30,
        });
        let draft;
        try {
          draft = await writePlan(ai, promptCtx, AbortSignal.any([signal, AbortSignal.timeout(Math.min(ATTEMPT_MS, remaining - 10_000))]), previous);
        } catch (err) {
          signal.throwIfAborted();
          aiError = describeAiError(err);
          console.error(`[plano] IA falhou (${ai.provider}): ${aiError}`);
          break;
        }
        if (isEmptyDraft(draft)) {
          previous = { draft, erros: ["a resposta não trouxe um plano em JSON no formato pedido"] };
          continue;
        }
        const { plan, recusados } = resolvePlan(draft, rctx);
        const check = checkPlanStage({ ...data, plan });
        best = { plan, check };
        const errs = [...recusados.map((r) => `id que não existe: ${r}`), ...planErrors(check)];
        if (!errs.length) break;
        previous = { draft, erros: errs };
      }

      if (!best) {
        send("error", { message: aiError || "A IA não devolveu um plano válido. Tente de novo." });
        return;
      }
      const latest = await loadWorkflow(id);
      const saved = await saveWorkflow(id, { ...latest, history, firstProject }, { plan: { ...best.plan, geradoEm: generatedAt.toISOString() } });
      if (best.check.erros.length) {
        send("warning", { message: `O plano foi salvo, mas a trava ainda barra: ${best.check.erros.join("; ")}` });
      }
      if (aiError) send("warning", { message: aiError });
      send("done", { ...workflowView(saved), progress: 100 });
    } catch (err) {
      console.error("[plano] falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      send("error", {
        message: req.signal.aborted
          ? "Geração cancelada."
          : signal.aborted
            ? "O plano passou do tempo máximo. Tente novamente."
            : "Não foi possível gerar o plano. Tente de novo.",
      });
    }
  });
}
