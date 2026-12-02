import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { canAccessPreview, requireUser } from "@/lib/auth/guard";
import { limitAuthenticated } from "@/lib/net/rate-limit";
import { inventedPhrases } from "@/lib/proposal/identity";
import { PlanDraftSchema, resolveContext, resolvePlan } from "@/lib/proposal/plan-draft";
import { BriefingSchema, OPENING_IDS, PROMISE_TYPES, VoiceSchema, type Identity } from "@/lib/proposal/schemas";
import { advance, checkStages, isReached, READY_STAGES, STAGE_LABELS } from "@/lib/proposal/stages";
import { tasteContext } from "@/lib/proposal/summary";
import { loadTaste, TASTE_KINDS, tasteLeaks, type TasteEntry } from "@/lib/proposal/taste";
import { loadWorkflow, saveWorkflow, workflowView, type Workflow } from "@/lib/proposal/workflow";

type Ctx = { params: Promise<{ id: string }> };
const MAX_BODY = 200_000;

/** Da identidade, o usuário só edita o que é julgamento dele; o medido vem da captura. */
const IdentityEditSchema = z.object({
  desenhoMarca: z.string().max(400).optional(),
  fotos: z
    .array(z.object({ url: z.string().max(4096), classe: z.enum(["A", "B", "C"]).nullable(), motivo: z.string().max(200).optional() }))
    .max(50)
    .optional(),
  promessas: z.array(z.object({ tipo: z.enum(PROMISE_TYPES), decisao: z.string().max(300) })).max(10).optional(),
});

const Body = z.object({
  briefing: BriefingSchema.optional(),
  voice: VoiceSchema.optional(),
  identity: IdentityEditSchema.optional(),
  /** Das referências, o usuário só edita a escolha; o capturado vem da busca. */
  escolha: z
    .object({ esqueleto: z.string().max(10), itens: z.array(z.string().max(10)).max(60), observacao: z.string().max(1000).optional() })
    .optional(),
  /** Plano editado na tela, só com ids: o servidor resolve de novo. */
  plano: PlanDraftSchema.optional(),
  /** Abertura escolhida entre as três geradas. */
  abertura: z.enum(OPENING_IDS).optional(),
  /** Conferência: confirmar que olhou, nota e contestação da semelhança (nas palavras do usuário). */
  revisao: z
    .object({ confirmar: z.literal(true).optional(), nota: z.string().max(1000).optional(), contestacao: z.string().max(1000).optional() })
    .optional(),
  /** Veredito de gosto: global, por isso nada do lojista. O motivo é o que o usuário disse. */
  veredito: z
    .object({ kind: z.enum(TASTE_KINDS), principle: z.string().trim().min(3).max(300), reason: z.string().trim().min(2).max(500) })
    .optional(),
  /** Id de um veredito registrado por esta proposta. */
  removerVeredito: z.string().min(1).max(60).optional(),
  approve: z.enum(READY_STAGES).optional(),
});

async function guard(req: NextRequest, ctx: Ctx) {
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const limited = limitAuthenticated(req, "workflow");
  if (limited) return limited;
  const { id } = await ctx.params;
  const preview = await prisma.storePreview.findUnique({ where: { id }, select: { id: true, ownerId: true } });
  if (!preview || !canAccessPreview(user, preview.ownerId)) {
    return NextResponse.json({ error: "Preview não encontrado" }, { status: 404 });
  }
  return preview;
}

function editIdentity(current: Identity, edit: z.infer<typeof IdentityEditSchema>): Identity {
  const fotos = new Map(edit.fotos?.map((f) => [f.url, f]));
  const decisoes = new Map(edit.promessas?.map((p) => [p.tipo, p.decisao]));
  return {
    ...current,
    desenhoMarca: edit.desenhoMarca ?? current.desenhoMarca,
    fotos: current.fotos.map((f) => {
      const e = fotos.get(f.url);
      return e ? { ...f, classe: e.classe ?? undefined, motivo: e.motivo ?? f.motivo } : f;
    }),
    promessas: current.promessas.map((p) => ({ ...p, decisao: decisoes.get(p.tipo) ?? p.decisao })),
  };
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const p = await guard(req, ctx);
  if (p instanceof Response) return p;
  return NextResponse.json(workflowView(await loadWorkflow(p.id)));
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const p = await guard(req, ctx);
  if (p instanceof Response) return p;

  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "Conteúdo grande demais." }, { status: 413 });
  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    /* cai na validação */
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos para esta etapa." }, { status: 400 });
  const body = parsed.data;

  const current = await loadWorkflow(p.id);
  const patch: Partial<Workflow> = {};
  if (body.briefing) patch.briefing = body.briefing;
  if (body.identity) {
    if (!current.identity) return NextResponse.json({ error: "Capture a identidade da loja antes de editar." }, { status: 409 });
    patch.identity = editIdentity(current.identity, body.identity);
  }
  if (body.voice) {
    const invented = inventedPhrases(body.voice, current.identity);
    if (invented.length) {
      return NextResponse.json(
        { error: `Frase que não está na captura da loja: "${(invented[0] ?? "").slice(0, 80)}". Inclua como frase manual, com a fonte.` },
        { status: 400 },
      );
    }
    patch.voice = body.voice;
  }

  if (body.escolha) {
    if (!current.references) return NextResponse.json({ error: "Busque as referências antes de escolher." }, { status: 409 });
    patch.references = { ...current.references, escolha: body.escolha };
  }

  if (body.plano) {
    if (!isReached(current.stage, "plano")) return NextResponse.json({ error: "Aprove as referências antes de editar o plano." }, { status: 409 });
    // O briefing que vem junto (pedidos) já vale para as autorizações deste plano
    const { plan, recusados } = resolvePlan(body.plano, resolveContext({ ...current, ...patch }));
    if (recusados.length) {
      return NextResponse.json({ error: `O plano aponta para algo que não existe ou não é permitido: ${recusados.slice(0, 3).join("; ")}.` }, { status: 400 });
    }
    patch.plan = { ...plan, geradoEm: current.plan?.geradoEm ?? new Date().toISOString(), abertura_escolhida: current.plan?.abertura_escolhida };
  }

  if (body.abertura) {
    if (!isReached(current.stage, "aberturas") || !current.openings?.opcoes.some((o) => o.id === body.abertura)) {
      return NextResponse.json({ error: "Gere as aberturas antes de escolher." }, { status: 409 });
    }
    patch.openings = { ...current.openings, escolhida: body.abertura };
    const plan = patch.plan ?? current.plan;
    if (plan) patch.plan = { ...plan, abertura_escolhida: body.abertura };
  }

  if (body.revisao) {
    if (!isReached(current.stage, "conferencia") || !current.review) {
      return NextResponse.json({ error: "Faça a conferência antes de confirmar." }, { status: 409 });
    }
    const { confirmar, nota, contestacao } = body.revisao;
    const review = { ...current.review };
    if (nota !== undefined) review.nota = nota.trim() || undefined;
    if (contestacao !== undefined) review.contestacao = contestacao.trim() || undefined;
    if (confirmar) review.confirmadaEm = new Date().toISOString();
    patch.review = review;
  }

  // Veredito: tudo é validado antes; a mudança no gosto e a gravação do workflow vão juntas
  let removeId: string | undefined;
  let newVerdict: TasteEntry | undefined;
  if (body.veredito || body.removerVeredito) {
    if (!isReached(current.stage, "entrega") || !current.summary) {
      return NextResponse.json({ error: "Gere o resumo da entrega antes de registrar o gosto." }, { status: 409 });
    }
    if (body.removerVeredito) {
      removeId = body.removerVeredito;
      // Só o que esta proposta registrou: as sementes do gosto e os vereditos de outras propostas ficam
      if (!current.summary.vereditos.some((v) => v.id === removeId)) return NextResponse.json({ error: "Veredito não encontrado nesta proposta." }, { status: 404 });
    }
    if (body.veredito) {
      const { kind, principle, reason } = body.veredito;
      const leaks = tasteLeaks(`${principle}\n${reason}`, tasteContext(current, current.extracted ?? null));
      if (leaks.length) {
        return NextResponse.json(
          { error: `O veredito cita dado da loja: ${leaks.slice(0, 3).join(", ")}. O gosto vale para todas as propostas; escreva sem nome, produto, endereço ou contato.`, vazamentos: leaks },
          { status: 400 },
        );
      }
      newVerdict = { kind, principle, reason };
    }
  }

  let saved: Workflow;
  if (removeId || newVerdict) {
    // A tabela vazia é semeada com o gosto da skill antes do primeiro veredito novo (idempotente, global)
    if (newVerdict) await loadTaste(prisma).catch(() => undefined);
    const summary = current.summary!;
    saved = await prisma.$transaction(async (tx) => {
      let vereditos = summary.vereditos;
      if (removeId) {
        await tx.tasteVerdict.deleteMany({ where: { id: removeId } });
        vereditos = vereditos.filter((v) => v.id !== removeId);
      }
      if (newVerdict) {
        const row = await tx.tasteVerdict.create({ data: newVerdict });
        vereditos = [...vereditos, { id: row.id, ...newVerdict, em: new Date().toISOString() }];
      }
      return saveWorkflow(p.id, current, { ...patch, summary: { ...summary, vereditos } }, tx);
    });
  } else saved = await saveWorkflow(p.id, current, patch);
  if (body.approve) {
    if (!isReached(saved.stage, body.approve)) {
      return NextResponse.json({ error: `Aprove antes a etapa ${STAGE_LABELS[saved.stage]}.` }, { status: 409 });
    }
    const { erros } = checkStages(saved)[body.approve];
    if (erros.length) return NextResponse.json({ error: "A etapa ainda tem pendências.", ...workflowView(saved) }, { status: 409 });
    // Aprovar a entrega conclui a proposta: a etapa continua "entrega"
    const done = body.approve === "entrega" && saved.summary ? { summary: { ...saved.summary, concluidaEm: new Date().toISOString() } } : {};
    saved = await saveWorkflow(p.id, saved, { stage: advance(saved.stage, body.approve), ...done });
  }
  return NextResponse.json(workflowView(saved));
}
