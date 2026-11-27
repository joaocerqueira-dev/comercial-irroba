import { z } from "zod";

/**
 * Formatos dos artefatos da skill-lime (notas/*.json), guardados em ProposalWorkflow.
 * Campos são opcionais e tolerantes de propósito: quem cobra o preenchimento é a trava
 * (plan-check.ts), que devolve a mensagem certa em vez de um erro genérico de schema.
 */

const text = z.string().optional();

export const WORKFLOW_STAGES = [
  "briefing",
  "identidade",
  "referencias",
  "plano",
  "aberturas",
  "home",
  "conferencia",
  "entrega",
] as const;
export const WorkflowStageSchema = z.enum(WORKFLOW_STAGES);
export type WorkflowStage = z.infer<typeof WorkflowStageSchema>;

/** Passo 0 do SKILL.md. As frases de autorização são copiadas literalmente do usuário. */
export const BriefingSchema = z.object({
  modeloNegocio: text,
  publico: text,
  sentirEm5s: text,
  naoPodeMudar: text,
  direcaoCor: z.enum(["manter", "mais-clara", "mais-escura", "ajuste"]).optional(),
  imagens: z.enum(["atuais", "novas"]).optional(),
  versoes: z.enum(["uma", "duas", "so-rica"]).optional(),
  problemaReal: text,
  autorizaCondicoes: text,
  autorizaNavegacaoCategoria: text,
  lojasAdmiradas: text,
  podeUsarRedes: z.boolean().optional(),
  suposicoes: z.array(z.string()).optional(),
});
export type Briefing = z.infer<typeof BriefingSchema>;

/** notas/voz.json */
export const VoicePhraseSchema = z.object({
  id: z.union([z.number(), z.string()]),
  frase: text,
  fonte: text,
});
export const VoiceSchema = z.object({
  comoChamaCliente: text,
  palavrasQueNuncaUsa: z.array(z.string()).optional(),
  frases: z.array(VoicePhraseSchema).default([]),
});
export type Voice = z.infer<typeof VoiceSchema>;

/** notas/referencias.json */
export const ReferenceBlockSchema = z.object({
  ordem: z.number().optional(),
  composicao: text,
  funcao: text,
});
export const ReferenceSchema = z.object({
  nome: text,
  url: text,
  tipo: z.string().optional(), // "segmento" | "fora do segmento"
  achada_em: text,
  pagina_inteira: z.boolean().optional(),
  capturas: z.array(z.string()).default([]),
  blocos: z.array(ReferenceBlockSchema).default([]),
  mecanismos: z.array(z.string()).default([]),
  nao_serve: text,
});
export type Reference = z.infer<typeof ReferenceSchema>;

export const ReferencesSchema = z.object({
  perfil: z
    .object({
      produto: text,
      faixaPreco: text,
      publico: text,
      modeloNegocio: text,
      estilo: text,
      regiao: text,
    })
    .optional(),
  candidatas: z.array(z.object({ nome: text, url: text, achada_em: text })).default([]),
  referencias: z.array(ReferenceSchema).default([]),
});
export type References = z.infer<typeof ReferencesSchema>;

/** notas/plano.json (formato do topo de scripts/checar_plano.py) */
export const PlanBlockSchema = z.object({
  id: text,
  tipo: text,
  arquivo: text,
  mecanismo: text,
  parecido_com: text,
  forma: text,
  duvida: text,
  evidencia: text,
  referencia: text,
  titulo: text,
  origem_titulo: text,
  so_desta_loja: text,
  autorizado: text,
});
export type PlanBlock = z.infer<typeof PlanBlockSchema>;

export const PlanSchema = z.object({
  loja: text,
  ideia_central: text,
  evidencia_ideia: z.array(z.string()).default([]),
  esqueleto_de: text,
  o_que_do_esqueleto: text,
  abertura_escolhida: text,
  autorizado_mais_blocos: text,
  blocos: z.array(PlanBlockSchema).default([]),
});
export type Plan = z.infer<typeof PlanSchema>;

/** Uma proposta anterior, como o histórico de blocos a enxerga. */
export interface HistoryEntry {
  projeto: string;
  data: string; // ISO
  blocos: Array<{ mecanismo: string; forma?: string }>;
}
