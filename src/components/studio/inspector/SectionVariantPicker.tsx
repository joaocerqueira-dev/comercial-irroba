"use client";

import {
  SECTION_VARIANTS,
  SECTION_VARIANT_VALUES,
  resolveVariant,
  type SectionVariantInfo,
  type VariantSection,
} from "@/lib/layout-patterns/section-variants";
import type { StoreBlueprint } from "@/lib/types/blueprint";

interface Props {
  section: VariantSection;
  bp: StoreBlueprint;
  onUpdateBp: (updater: (prev: StoreBlueprint) => StoreBlueprint) => void;
}

/** "Estilo da seção": troca a variante visual; as que não existem no LIME saem como Conteúdo HTML. */
export function SectionVariantPicker({ section, bp, onUpdateBp }: Props) {
  const current = resolveVariant(bp, section) as string;
  const options = SECTION_VARIANT_VALUES[section] as readonly string[];
  const infos = SECTION_VARIANTS[section] as Record<string, SectionVariantInfo>;
  const currentInfo = infos[current];

  const choose = (value: string) =>
    onUpdateBp((prev) => ({
      ...prev,
      sections: {
        ...prev.sections,
        variants: { ...(prev.sections.variants ?? {}), [section]: value },
      },
    }));

  return (
    <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-3">
      <span className="block font-bold text-zinc-800">Estilo da seção</span>
      <div role="radiogroup" aria-label="Estilo da seção" className="grid grid-cols-3 gap-1.5">
        {options.map((value) => {
          const active = value === current;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              title={infos[value]?.description}
              onClick={() => choose(value)}
              className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                active
                  ? "border-brand-600 bg-brand-50 text-brand-700"
                  : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {infos[value]?.label ?? value}
            </button>
          );
        })}
      </div>
      {currentInfo && <p className="text-[11px] leading-snug text-zinc-500">{currentInfo.description}</p>}
      {currentInfo && !currentInfo.native && (
        <p className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
          Exportado como Conteúdo HTML: substitui o módulo nativo do LIME.
        </p>
      )}
    </div>
  );
}
