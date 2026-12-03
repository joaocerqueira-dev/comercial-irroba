"use client";

import { ColorField } from "@/components/studio/ColorField";
import { Field } from "@/components/ui/Field";
import type { StudioState } from "@/components/studio/useStudioState";

/** Aba Cores: botão Comprar, cards e rodapé (o tema geral fica em Configurações). */
export function ColorsTab({ studio }: { studio: StudioState }) {
  const {
    bp,
    updateBp,
  } = studio;

  return (
    <div className="space-y-4">
      <p className="rounded-xl border border-brand-200 bg-brand-50/60 p-3 text-xs text-zinc-700">
        Paleta, fontes, arredondamento e botões do tema ficam em <strong>Configurações</strong>, na barra superior.
        Cabeçalho e tarja informativa são editados clicando neles na prévia.
      </p>

      {/* Botões e Cards */}
      <div className="space-y-3 rounded-xl border border-zinc-200 p-3">
        <div className="font-bold text-zinc-800">Botão Comprar &amp; Cards</div>

        <div>
          <div className="mb-2">
            <Field label="Texto do Botão" labelClassName="mb-1 block text-zinc-500">
            <input
              type="text"
              value={bp.visualOverrides.pageProduct.buyButtonText}
              onChange={(e) =>
                updateBp((prev) => ({
                  ...prev,
                  visualOverrides: {
                    ...prev.visualOverrides,
                    pageProduct: {
                      ...prev.visualOverrides.pageProduct,
                      buyButtonText: e.target.value,
                    },
                  },
                }))
              }
              className="w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-zinc-900"
            />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <ColorField
              label="Comprar (Fundo)"
              value={bp.visualOverrides.productCard.buyBtnBackground}
              onChange={(v) =>
                updateBp((prev) => ({
                  ...prev,
                  visualOverrides: {
                    ...prev.visualOverrides,
                    productCard: {
                      ...prev.visualOverrides.productCard,
                      buyBtnBackground: v,
                    },
                  },
                }))
              }
            />
            <ColorField
              label="Comprar (Texto)"
              value={bp.visualOverrides.productCard.buyBtnForeground}
              contrastWith={bp.visualOverrides.productCard.buyBtnBackground}
              onChange={(v) =>
                updateBp((prev) => ({
                  ...prev,
                  visualOverrides: {
                    ...prev.visualOverrides,
                    productCard: {
                      ...prev.visualOverrides.productCard,
                      buyBtnForeground: v,
                    },
                  },
                }))
              }
            />
            <ColorField
              label="Comprar (Borda)"
              value={bp.visualOverrides.productCard.buyBtnBorder}
              onChange={(v) =>
                updateBp((prev) => ({
                  ...prev,
                  visualOverrides: {
                    ...prev.visualOverrides,
                    productCard: {
                      ...prev.visualOverrides.productCard,
                      buyBtnBorder: v,
                    },
                  },
                }))
              }
            />
            <ColorField
              label="Fundo dos Cards"
              value={bp.visualOverrides.productCard.cardBackground}
              onChange={(v) =>
                updateBp((prev) => ({
                  ...prev,
                  visualOverrides: {
                    ...prev.visualOverrides,
                    productCard: {
                      ...prev.visualOverrides.productCard,
                      cardBackground: v,
                    },
                  },
                }))
              }
            />
            <ColorField
              label="Cor do Preço"
              value={bp.visualOverrides.productCard.priceColor}
              onChange={(v) =>
                updateBp((prev) => ({
                  ...prev,
                  visualOverrides: {
                    ...prev.visualOverrides,
                    productCard: {
                      ...prev.visualOverrides.productCard,
                      priceColor: v,
                    },
                  },
                }))
              }
            />
            <ColorField
              label="Preço Antigo"
              value={bp.visualOverrides.productCard.oldPriceColor}
              onChange={(v) =>
                updateBp((prev) => ({
                  ...prev,
                  visualOverrides: {
                    ...prev.visualOverrides,
                    productCard: {
                      ...prev.visualOverrides.productCard,
                      oldPriceColor: v,
                    },
                  },
                }))
              }
            />
          </div>
        </div>
      </div>

      {/* Tarja, Cabeçalho & Rodapé */}
      <div className="space-y-2.5 rounded-xl border border-zinc-200 p-3">
        <div className="font-bold text-zinc-800">Rodapé</div>
        <div className="grid grid-cols-2 gap-2.5">
          <ColorField
            label="Rodapé (Fundo)"
            value={bp.visualOverrides.footer.background}
            onChange={(v) =>
              updateBp((prev) => ({
                ...prev,
                visualOverrides: {
                  ...prev.visualOverrides,
                  footer: { ...prev.visualOverrides.footer, background: v },
                },
              }))
            }
          />
          <ColorField
            label="Rodapé (Texto)"
            value={bp.visualOverrides.footer.foreground}
            contrastWith={bp.visualOverrides.footer.background}
            onChange={(v) =>
              updateBp((prev) => ({
                ...prev,
                visualOverrides: {
                  ...prev.visualOverrides,
                  footer: { ...prev.visualOverrides.footer, foreground: v },
                },
              }))
            }
          />
          <ColorField
            label="Faixa Legal (Fundo)"
            value={bp.visualOverrides.footer.legalBackground}
            onChange={(v) =>
              updateBp((prev) => ({
                ...prev,
                visualOverrides: {
                  ...prev.visualOverrides,
                  footer: { ...prev.visualOverrides.footer, legalBackground: v },
                },
              }))
            }
          />
          <ColorField
            label="Faixa Legal (Texto)"
            value={bp.visualOverrides.footer.legalForeground}
            contrastWith={bp.visualOverrides.footer.legalBackground}
            onChange={(v) =>
              updateBp((prev) => ({
                ...prev,
                visualOverrides: {
                  ...prev.visualOverrides,
                  footer: { ...prev.visualOverrides.footer, legalForeground: v },
                },
              }))
            }
          />
        </div>

      </div>
    </div>
  );
}
