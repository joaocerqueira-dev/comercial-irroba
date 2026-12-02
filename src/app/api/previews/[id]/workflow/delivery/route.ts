import { NextRequest, NextResponse } from "next/server";
import { describeAiError } from "@/lib/ai/errors";
import { parseImagePrompts, writeImagePrompts, type ImagePromptContext } from "@/lib/ai/image-prompt-writer";
import { getUserTextAi } from "@/lib/ai/providers";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import type { Summary } from "@/lib/proposal/schemas";
import { checkStages, isReached } from "@/lib/proposal/stages";
import { buildSummary, imageSlots, summaryPalette } from "@/lib/proposal/summary";
import { loadWorkflow, saveWorkflow, workflowView } from "@/lib/proposal/workflow";
import { eventStreamResponse } from "@/lib/sse/eventStreamResponse";

export const runtime = "nodejs";
export const maxDuration = 150;
const BUDGET_MS = 120_000;
const MIN_AI_MS = 10_000;

/**
 * Entrega: monta o resumo do que está gravado (sem IA) e, quando o briefing pede artes novas,
 * uma chamada à IA do usuário para os prompts de imagem. Se a IA falhar, o resumo é salvo
 * assim mesmo com aviso. Grava em `summary`, nunca no blueprint. SSE.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-delivery");
  if (limited) return limited;
  const { id } = await ctx.params;
  const preview = await prisma.storePreview.findUnique({ where: { id }, select: { id: true, ownerId: true } });
  if (!preview || !canAccessPreview(user, preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  const wf = await loadWorkflow(id);
  const checks = checkStages(wf);
  if (!isReached(wf.stage, "entrega") || !wf.blueprint?.proposalPlanHash || checks.home.erros.length || checks.conferencia.erros.length) {
    return NextResponse.json({ error: "Aprove a conferência antes da entrega." }, { status: 409 });
  }
  const wantsImages = wf.briefing?.imagens === "novas";
  // Quem executa paga: a IA é a do usuário da requisição, e só para os prompts
  const ai = wantsImages ? await getUserTextAi(user.id) : null;

  return eventStreamResponse(async (send) => {
    const started = Date.now();
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(BUDGET_MS)]);
    const remaining = () => BUDGET_MS - (Date.now() - started) - 5_000;
    const avisos: string[] = [];
    try {
      send("progress", { message: "Montando o resumo da entrega...", progress: 10 });
      const summary: Summary = buildSummary(wf, wf.extracted ?? null, new Date(started));

      if (wantsImages) {
        const slots = imageSlots(wf.plan, wf.blueprint);
        if (!slots.length) avisos.push("A home não tem abertura, banner ou bloco HTML para receber arte nova.");
        else if (!ai) avisos.push("Configure sua IA em Minha IA para gerar os prompts de imagem. O resumo foi salvo sem eles.");
        else if (remaining() > MIN_AI_MS) {
          send("progress", { message: "A IA está escrevendo os prompts de imagem...", progress: 40 });
          const promptCtx: ImagePromptContext = {
            loja: wf.storeName,
            segmento: wf.briefing?.modeloNegocio ?? wf.references?.perfil?.produto,
            publico: wf.briefing?.publico,
            plan: wf.plan!,
            slots,
            identity: wf.identity,
            paleta: summaryPalette(wf).map((c) => c.hex),
          };
          try {
            const raw = await writeImagePrompts(ai, promptCtx, AbortSignal.any([signal, AbortSignal.timeout(remaining())]));
            const { prompts, recusados } = parseImagePrompts(raw, promptCtx);
            if (prompts) summary.promptsImagem = prompts;
            else avisos.push("A IA não devolveu os prompts de imagem. O resumo foi salvo sem eles; gere de novo.");
            if (recusados.length) avisos.push(`A IA citou o que não existe e foi descartado: ${[...new Set(recusados)].slice(0, 5).join(", ")}`);
          } catch (err) {
            if (req.signal.aborted) throw err;
            const message = describeAiError(err);
            console.error(`[entrega] IA falhou (${ai.provider}): ${message}`);
            avisos.push(`${message} O resumo foi salvo sem os prompts de imagem.`);
          }
        } else avisos.push("Sem tempo para os prompts de imagem. O resumo foi salvo sem eles; gere de novo.");
      }

      const latest = await loadWorkflow(id);
      // O resumo vale para a home do início: se ela foi montada de novo, nada é gravado
      if (latest.blueprint?.proposalPlanHash !== summary.homeStamp) {
        send("error", { message: "A home foi montada de novo enquanto o resumo era feito; gere de novo." });
        return;
      }
      // Os vereditos já registrados continuam; um resumo novo precisa ser concluído de novo
      summary.vereditos = latest.summary?.vereditos ?? [];
      const saved = await saveWorkflow(id, latest, { summary });
      for (const message of avisos) send("warning", { message });
      send("done", { ...workflowView(saved), progress: 100 });
    } catch (err) {
      console.error("[entrega] falhou:", err instanceof Error ? err.message.split("\n")[0] : err);
      send("error", {
        message: req.signal.aborted
          ? "Entrega cancelada."
          : signal.aborted
            ? "A entrega passou do tempo máximo. Tente novamente."
            : "Não foi possível montar a entrega. Tente de novo.",
      });
    }
  });
}
