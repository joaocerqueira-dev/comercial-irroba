"use client";

import { useState } from "react";
import { FloatingEditorPanel } from "./FloatingEditorPanel";
import { AnnouncementInspector } from "./inspector/AnnouncementInspector";
import { HeaderInspector, headerScopeBadge } from "./inspector/HeaderInspector";
import type { InspectorTargetProps } from "./inspector/types";
import type { InspectorSelection } from "./inspectorTargets";
import type { StudioState } from "./useStudioState";

/**
 * Painel flutuante do modo Tema: "Cabeçalho" (alvos header*) ou "Tarja informativa" (announcement).
 * O conteúdo remonta ao trocar de alvo, para abrir o acordeão da área clicada; a posição do painel fica.
 */
export function FloatingThemePanel({ studio, selection }: { studio: StudioState; selection: InspectorSelection }) {
  const [categoryDraft, setCategoryDraft] = useState("");
  const isTarja = selection.targetId === "announcement";
  const props: InspectorTargetProps = {
    previewId: studio.id,
    bp: studio.bp,
    baselineBp: studio.baselineBp,
    pageScope: studio.pageScope,
    selection,
    onUpdateBp: studio.updateBp,
    onSelect: (next) => studio.selectAndFocusElement(next, Boolean(next)),
    onToggleSection: studio.toggleSection,
    onMoveSection: studio.moveSection,
    onDownloadBenefitsPng: studio.handleDownloadBenefitsPng,
    categoryDraft,
    onCategoryDraftChange: setCategoryDraft,
  };

  return (
    <FloatingEditorPanel
      title={isTarja ? "Tarja informativa" : "Cabeçalho"}
      scopeBadge={isTarja ? undefined : headerScopeBadge(studio.pageScope)}
      onClose={() => studio.selectAndFocusElement(null)}
    >
      {isTarja ? <AnnouncementInspector {...props} /> : <HeaderInspector key={selection.targetId} {...props} />}
    </FloatingEditorPanel>
  );
}
