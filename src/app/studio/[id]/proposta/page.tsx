import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getUserTextAi } from "@/lib/ai/providers";
import { canAccessPreview, requirePageUser } from "@/lib/auth/guard";
import { loadWorkflow, workflowView } from "@/lib/proposal/workflow";
import { ProposalWizard } from "@/components/studio/workflow/ProposalWizard";

export const dynamic = "force-dynamic";

/** Modo Proposta Lime: assistente em etapas (skill migrar-lime). */
export default async function PropostaPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const preview = await prisma.storePreview.findUnique({
    where: { id },
    select: { id: true, ownerId: true, storeName: true, sourceUrl: true },
  });
  if (!preview || !canAccessPreview(user, preview.ownerId)) notFound();
  const [workflow, ai] = await Promise.all([loadWorkflow(id), getUserTextAi(user.id)]);
  return (
    <ProposalWizard
      previewId={preview.id}
      storeName={preview.storeName}
      sourceUrl={preview.sourceUrl}
      hasTextAi={Boolean(ai)}
      initial={workflowView(workflow)}
    />
  );
}
