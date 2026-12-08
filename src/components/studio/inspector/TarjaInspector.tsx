"use client";

import { BenefitsBannerEditor } from "../editors/BannerEditor";
import { SectionVariantPicker } from "./SectionVariantPicker";
import type { InspectorTargetProps } from "./types";

/** Tarja informativa (benefícios): mesmo editor da aba Banners. */
export function TarjaInspector({ previewId, bp, onUpdateBp, onDownloadBenefitsPng }: InspectorTargetProps) {
  return (
    <div className="space-y-3">
      <SectionVariantPicker section="tarja" bp={bp} onUpdateBp={onUpdateBp} />
      <BenefitsBannerEditor
        variant="inspector"
        previewId={previewId}
        bp={bp}
        onUpdateBp={onUpdateBp}
        onDownloadBenefitsPng={onDownloadBenefitsPng}
      />
    </div>
  );
}
