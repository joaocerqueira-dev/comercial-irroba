"use client";

import { ArrowDown, ArrowUp, CornerDownRight, Plus, Trash2 } from "lucide-react";
import type { StoreBlueprint } from "@/lib/types/blueprint";
import { randomId } from "@/lib/client/randomId";
import { CategoryAdder } from "../editors/CategoryAdder";

type Categories = StoreBlueprint["sections"]["categories"];

interface HeaderCategoriesEditorProps {
  bp: StoreBlueprint;
  onUpdateBp: (updater: (prev: StoreBlueprint) => StoreBlueprint) => void;
  draft: string;
  onDraftChange: (next: string) => void;
}

function move<T>(arr: readonly T[], from: number, to: number): T[] {
  const next = [...arr];
  if (to < 0 || to >= next.length) return next;
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return [...arr];
  next.splice(to, 0, moved);
  return next;
}

const iconBtn =
  "rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40";

/** Itens do menu (categorias de 1º nível) e as subcategorias de cada um: ordem, nome, remover e adicionar filho. */
export function HeaderCategoriesEditor({ bp, onUpdateBp, draft, onDraftChange }: HeaderCategoriesEditorProps) {
  const categories = bp.sections.categories;
  const update = (fn: (cats: Categories) => Categories) =>
    onUpdateBp((prev) => ({ ...prev, sections: { ...prev.sections, categories: fn(prev.sections.categories) } }));
  const updateChildren = (idx: number, fn: (children: Categories[number]["children"]) => Categories[number]["children"]) =>
    update((cats) => cats.map((c, i) => (i === idx ? { ...c, children: fn(c.children ?? []) } : c)));

  return (
    <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5">
      <div className="text-xs font-semibold text-zinc-800">Itens do menu</div>
      <CategoryAdder
        value={draft}
        onValueChange={onDraftChange}
        onUpdateBp={onUpdateBp}
        submitOnEnter
        placeholder="Adicionar categoria..."
        className="flex gap-1.5"
        inputClassName="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5"
        buttonClassName="inline-flex items-center gap-1 rounded-lg bg-irroba-ink px-2.5 py-1.5 font-semibold text-white hover:bg-zinc-800"
        buttonAriaLabel="Adicionar categoria"
        buttonContent={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
      />

      <ul className="space-y-2">
        {categories.map((cat, idx) => (
          <li key={idx} className="space-y-1 rounded-lg border border-zinc-200 bg-white p-1.5">
            <div className="flex items-center gap-0.5">
              <input
                aria-label={`Categoria ${idx + 1}`}
                type="text"
                value={cat.label}
                onChange={(e) =>
                  update((cats) => cats.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)))
                }
                className="min-w-0 flex-1 rounded border border-zinc-200 px-2 py-1 text-zinc-800"
              />
              <button
                type="button"
                aria-label={`Mover categoria ${cat.label || idx + 1} para cima`}
                disabled={idx === 0}
                onClick={() => update((cats) => move(cats, idx, idx - 1))}
                className={iconBtn}
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Mover categoria ${cat.label || idx + 1} para baixo`}
                disabled={idx === categories.length - 1}
                onClick={() => update((cats) => move(cats, idx, idx + 1))}
                className={iconBtn}
              >
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Adicionar subcategoria em ${cat.label || `Categoria ${idx + 1}`}`}
                title="Adicionar subcategoria"
                onClick={() =>
                  updateChildren(idx, (children) => [
                    ...children,
                    { label: `Subcategoria ${children.length + 1}`, href: `#cat-${randomId()}` },
                  ])
                }
                className={iconBtn}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={`Remover categoria ${cat.label || idx + 1}`}
                onClick={() => update((cats) => cats.filter((_, i) => i !== idx))}
                className="rounded p-1 text-zinc-400 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {(cat.children ?? []).length > 0 && (
              <ul className="space-y-1 pl-3" aria-label={`Subcategorias de ${cat.label || `Categoria ${idx + 1}`}`}>
                {(cat.children ?? []).map((child, cIdx, children) => (
                  <li key={cIdx} className="flex items-center gap-0.5">
                    <CornerDownRight className="h-3 w-3 shrink-0 text-zinc-300" aria-hidden="true" />
                    <input
                      aria-label={`Subcategoria ${cIdx + 1} de ${cat.label || `Categoria ${idx + 1}`}`}
                      type="text"
                      value={child.label}
                      onChange={(e) =>
                        updateChildren(idx, (list) =>
                          list.map((c, i) => (i === cIdx ? { ...c, label: e.target.value } : c))
                        )
                      }
                      className="min-w-0 flex-1 rounded border border-zinc-200 px-2 py-0.5 text-zinc-800"
                    />
                    <button
                      type="button"
                      aria-label={`Mover subcategoria ${child.label || cIdx + 1} para cima`}
                      disabled={cIdx === 0}
                      onClick={() => updateChildren(idx, (list) => move(list, cIdx, cIdx - 1))}
                      className={iconBtn}
                    >
                      <ArrowUp className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Mover subcategoria ${child.label || cIdx + 1} para baixo`}
                      disabled={cIdx === children.length - 1}
                      onClick={() => updateChildren(idx, (list) => move(list, cIdx, cIdx + 1))}
                      className={iconBtn}
                    >
                      <ArrowDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remover subcategoria ${child.label || cIdx + 1}`}
                      onClick={() => updateChildren(idx, (list) => list.filter((_, i) => i !== cIdx))}
                      className="rounded p-1 text-zinc-400 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
