import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { describeAiError } from "@/lib/ai/errors";
import { getUserTextAi } from "@/lib/ai/providers";
import { suggestPrinciple } from "@/lib/ai/verdict-writer";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { prisma } from "@/lib/db";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { homeSectionsFromPlan } from "@/lib/proposal/home";
import { isReached } from "@/lib/proposal/stages";
import { tasteContext } from "@/lib/proposal/summary";
import { DEFAULT_TASTE, loadTaste, TASTE_KINDS, tasteLeaks } from "@/lib/proposal/taste";
import { loadWorkflow } from "@/lib/proposal/workflow";

export const runtime = "nodejs";
export const maxDuration = 30;
const AI_MS = 25_000;

const Body = z.object({
  kind: z.enum(TASTE_KINDS),
  reason: z.string().trim().min(2).max(500),
  principle: z.string().max(300).optional(),
});

/**
 * Sugere o princípio do veredito a partir das palavras do usuário. Nada é gravado: o usuário
 * edita e registra pelo PATCH, que confere de novo. Sugestão que cita a loja é recusada.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow-verdict");
  if (limited) return limited;
  const { id } = await ctx.params;
  const preview = await prisma.storePreview.findUnique({ where: { id }, select: { id: true, ownerId: true } });
  if (!preview || !canAccessPreview(user, preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Escreva o motivo com as suas palavras." }, { status: 400 });
  const wf = await loadWorkflow(id);
  if (!isReached(wf.stage, "entrega")) return NextResponse.json({ error: "Chegue à entrega antes de registrar o gosto." }, { status: 409 });
  const ai = await getUserTextAi(user.id);
  if (!ai) return NextResponse.json({ error: "Configure sua IA em Minha IA para sugerir o princípio." }, { status: 400 });

  const { kind, reason, principle: draft } = parsed.data;
  // Só o recurso do Lime e o mecanismo: nada de título ou texto da loja
  const estrutura = (wf.plan ? homeSectionsFromPlan(wf.plan) : []).map((s) => `${s.recurso}${s.mecanismo ? ` (${s.mecanismo})` : ""}`);
  const examples = await loadTaste(prisma).catch(() => DEFAULT_TASTE);
  let principle: string;
  try {
    principle = await suggestPrinciple(ai, { kind, reason, draft: draft?.trim() || undefined, estrutura, examples }, AbortSignal.any([req.signal, AbortSignal.timeout(AI_MS)]));
  } catch (err) {
    const message = describeAiError(err);
    console.error(`[veredito] IA falhou (${ai.provider}): ${message}`);
    return NextResponse.json({ error: message }, { status: 502 });
  }
  if (!principle) return NextResponse.json({ error: "A IA não sugeriu um princípio. Escreva com as suas palavras." }, { status: 502 });
  const leaks = tasteLeaks(principle, tasteContext(wf, wf.extracted ?? null));
  if (leaks.length) {
    return NextResponse.json(
      { error: `A sugestão citava dado da loja (${leaks.slice(0, 3).join(", ")}) e foi descartada. Escreva o princípio sem a loja.`, vazamentos: leaks },
      { status: 422 },
    );
  }
  return NextResponse.json({ principle });
}
