/** Briefing: o que o usuário responde, o que a IA coleta na loja e o que entra como suposição. */
import type { Briefing } from "./schemas";

/** Campos que a IA preenche a partir da loja, sempre com evidência. */
export const COLLECTED_FIELDS = ["modeloNegocio", "publico", "naoPodeMudar"] as const;
export type CollectedField = (typeof COLLECTED_FIELDS)[number];

/** Campos que só quem gera a proposta sabe. A IA nunca preenche. */
export const HUMAN_FIELDS = ["sentirEm5s", "problemaReal"] as const;

export type CollectedAnswer = { valor: string; evidencias: Array<{ trecho: string; fonte: string }> };
export type CollectedAnswers = Partial<Record<CollectedField, CollectedAnswer>>;

/** Começo do método: respostas humanas + padrões marcados como suposição. */
export function initialBriefing(human: { sentirEm5s: string; problemaReal: string; lojasAdmiradas?: string }): Briefing {
  return {
    ...human,
    direcaoCor: "manter",
    imagens: "atuais",
    versoes: "so-rica",
    podeUsarRedes: true,
    suposicoes: ["direcaoCor", "imagens", "versoes"],
  };
}

/** Aplica o que a IA coletou sem passar por cima do que o usuário escreveu. */
export function applyCollected(briefing: Briefing | null, answers: CollectedAnswers): Briefing {
  const b: Briefing = { ...briefing };
  const guesses = new Set(b.suposicoes ?? []);
  const coletado = { ...b.coletado };
  for (const field of COLLECTED_FIELDS) {
    const a = answers[field];
    if (!a?.valor.trim()) continue;
    const mine = b[field]?.trim();
    if (mine && mine !== coletado[field]?.valor) continue;
    b[field] = a.valor;
    coletado[field] = a;
    // Sem prova na loja, ou decisão que é do lojista: fica marcado para confirmar
    if (!a.evidencias.length || field === "naoPodeMudar") guesses.add(field);
    else guesses.delete(field);
  }
  return { ...b, coletado, suposicoes: [...guesses] };
}
