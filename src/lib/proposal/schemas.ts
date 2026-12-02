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
  direcaoCorDetalhe: text,
  imagens: z.enum(["atuais", "novas"]).optional(),
  versoes: z.enum(["uma", "duas", "so-rica"]).optional(),
  problemaReal: text,
  autorizaCondicoes: text,
  autorizaNavegacaoCategoria: text,
  /** Pedidos do cliente, com as palavras dele. Escritos por quem gera a proposta, nunca pela IA: é daí que sai `autorizado`. */
  pedidos: z.array(z.string().max(500)).max(20).default([]),
  lojasAdmiradas: text,
  podeUsarRedes: z.boolean().optional(),
  /** Campos que o usuário não soube responder e preencheu como suposição. */
  suposicoes: z.array(z.string()).optional(),
  /** O que a IA coletou na loja, com a prova. O texto que vale é o do campo, que o usuário pode corrigir. */
  coletado: z
    .record(
      z.string(),
      z.object({ valor: z.string(), evidencias: z.array(z.object({ trecho: z.string(), fonte: z.string() })) }),
    )
    .optional(),
});
/** Tipo de entrada: `pedidos` pode faltar em briefings antigos e em literais; leia com `?? []`. */
export type Briefing = z.input<typeof BriefingSchema>;

/** notas/voz.json */
export const VoicePhraseSchema = z.object({
  id: z.union([z.number(), z.string()]),
  frase: text,
  fonte: text,
  /** "site": literal, saiu da captura. "manual": colada pelo usuário (Instagram, avaliações). */
  origem: z.enum(["site", "manual"]).optional(),
});
export const VoiceSchema = z.object({
  comoChamaCliente: text,
  palavrasQueNuncaUsa: z.array(z.string()).optional(),
  frases: z.array(VoicePhraseSchema).default([]),
});
export type Voice = z.infer<typeof VoiceSchema>;

/** notas/identidade.md + notas/fotos.md: o que foi medido na loja, sempre com a página de origem. */
export const PhotoSchema = z.object({
  url: z.string(),
  alt: text,
  pagina: text,
  largura: z.number().optional(),
  altura: z.number().optional(),
  /** A: campanha ou estúdio. B: boa luz, loja ou rua. C: selfie, bastidor, baixa resolução. */
  classe: z.enum(["A", "B", "C"]).optional(),
  motivo: text,
});
export type Photo = z.infer<typeof PhotoSchema>;

export const PROMISE_TYPES = ["frete", "parcelas", "pix", "cupom"] as const;
export const PromiseSchema = z.object({
  tipo: z.enum(PROMISE_TYPES),
  ocorrencias: z.array(
    z.object({ lugar: z.enum(["tarja", "ficha", "politica", "redes"]), valor: z.string(), trecho: z.string(), fonte: z.string() }),
  ),
  situacao: z.enum(["conferida", "uma-fonte", "conflito"]),
  /** O que usar na proposta, nas palavras do usuário. Obrigatório quando há conflito. */
  decisao: text,
});
export type StorePromise = z.infer<typeof PromiseSchema>;

export const IdentitySchema = z.object({
  capturadaEm: z.string(),
  paginas: z.array(z.object({ tipo: z.string(), url: z.string(), titulo: text, erro: text })),
  paleta: z.object({
    fundos: z.array(z.string()),
    textos: z.array(z.string()),
    botoes: z.array(z.string()),
    artes: z.array(z.object({ hex: z.string(), fonte: z.string() })),
  }),
  fontes: z.array(z.string()),
  logo: text,
  /** Uma frase sobre o desenho das letras do logo e das artes: é daí que sai a fonte da proposta. */
  desenhoMarca: text,
  menu: z.array(z.string()),
  redes: z.array(z.string()),
  promessas: z.array(PromiseSchema),
  fotos: z.array(PhotoSchema),
  frasesCandidatas: z.array(z.object({ frase: z.string(), fonte: z.string() })),
  problemas: z.array(z.string()),
});
export type Identity = z.infer<typeof IdentitySchema>;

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
  /** "informada": link do usuário. "buscada": achada pela busca na web. */
  origem: z.enum(["informada", "buscada"]).optional(),
  /** Por que a captura não serviu (site fora do ar, bloqueado). */
  erro: text,
  /** Ideias de visual lidas na captura. Entram como inspiração, nunca como cópia. */
  ideias: z.array(z.string()).default([]),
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
  /** `motivo`: por que um site achado pela busca não foi estudado. */
  candidatas: z.array(z.object({ nome: text, url: text, achada_em: text, tipo: text, motivo: text })).default([]),
  referencias: z.array(ReferenceSchema).default([]),
  /** O que o usuário escolheu no painel: R2 (esqueleto), R1.2 (mecanismo), R1.v1 (ideia de visual). */
  escolha: z.object({ esqueleto: text, itens: z.array(z.string()).default([]), observacao: text }).optional(),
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

/** Tema da proposta: cores medidas na loja (hex) e fontes. */
export const PlanThemeSchema = z.object({
  fundo: text,
  texto: text,
  primaria: text,
  secundaria: text,
  botao: text,
  fonteTitulo: text,
  fonteTexto: text,
  motivoFonte: text,
});
export type PlanTheme = z.infer<typeof PlanThemeSchema>;

export const PlanSchema = z.object({
  loja: text,
  ideia_central: text,
  evidencia_ideia: z.array(z.string()).default([]),
  esqueleto_de: text,
  o_que_do_esqueleto: text,
  abertura_escolhida: text,
  autorizado_mais_blocos: text,
  blocos: z.array(PlanBlockSchema).default([]),
  tema: PlanThemeSchema.optional(),
  /** Quando a IA gerou o plano (ISO). O histórico só considera propostas anteriores a isto. */
  geradoEm: text,
});
export type Plan = z.infer<typeof PlanSchema>;

/** Uma proposta anterior, como o histórico de blocos a enxerga. */
export interface HistoryEntry {
  projeto: string;
  data: string; // ISO
  blocos: Array<{ mecanismo: string; forma?: string }>;
}

export const OPENING_IDS = ["A", "B", "C"] as const;
export const OPENING_AXES = ["composicao", "foto", "tipografia"] as const;

/**
 * Uma das três aberturas (passo 4 da skill-lime). `tipo` vem do primeiro bloco do plano:
 * "html" é um bloco de Conteúdo HTML; "banner" é uma variação do Banner v2 nativo, sem HTML.
 */
export const OpeningSchema = z.object({
  id: z.enum(OPENING_IDS),
  tipo: z.enum(["html", "banner"]),
  /** R*, R*.n ou R*.v*: a referência que inspira esta abertura. */
  referencia: text,
  /** Onde ela difere das outras duas. */
  eixo: z.enum(OPENING_AXES),
  /** A composição em poucas palavras ("foto sangrando à direita, título empilhado"). */
  composicao: text,
  titulo: text,
  /** voz:N, fato:F* (fonte) ou sem-titulo, como no plano. */
  origem_titulo: text,
  /** Já sanitizado, com o <style> preso ao prefixo. */
  html: text,
  /** `foto` é o id P* da identidade; `url` é o endereço dela no momento da geração. */
  banner: z.object({ foto: z.string(), url: z.string(), titulo: z.string(), cta: z.string() }).optional(),
  prefix: z.string(),
  /** Caminhos públicos: [computador 1440, celular 390]. */
  capturas: z.array(z.string()).default([]),
  avisos: z.array(z.string()).default([]),
});
export type Opening = z.infer<typeof OpeningSchema>;

export const OpeningsSchema = z.object({
  /** Hash do plano de onde saíram: plano editado depois deixa as aberturas obsoletas. */
  planHash: z.string(),
  geradasEm: z.string(),
  opcoes: z.array(OpeningSchema).max(3).default([]),
  escolhida: z.enum(OPENING_IDS).optional(),
});
export type Openings = z.infer<typeof OpeningsSchema>;

/** Id de proposta anterior na conferência (rótulo anônimo, nunca o nome da loja). */
export const REVIEW_HOME_IDS = ["H1", "H2", "H3"] as const;

const ReviewTestSchema = z.object({ secao: z.string(), passa: z.boolean(), porque: z.string() });

/**
 * Conferência da home (passo 5 da skill-lime, notas/revisao.md). Vale para a home de onde
 * saiu: `homeStamp` é o `proposalPlanHash` do blueprint e `homeHash` o sha do documento compilado.
 */
export const ReviewSchema = z.object({
  homeStamp: z.string(),
  homeHash: z.string(),
  geradaEm: z.string(),
  /** A IA viu as capturas (sem visão ou sem captura, leu só a estrutura). */
  visual: z.boolean(),
  capturas: z.object({
    /** Esta proposta: [computador 1440, celular 390]. */
    home: z.array(z.string()).default([]),
    anteriores: z.array(z.object({ id: z.enum(REVIEW_HOME_IDS), data: z.string(), captura: z.string() })).default([]),
    referencias: z.array(z.object({ id: z.string(), captura: z.string() })).default([]),
  }),
  /** Propostas anteriores com que a home se parece, e em quê. Não vazio barra até haver contestação. */
  pareceCom: z.array(z.object({ id: z.enum(REVIEW_HOME_IDS), em: z.string() })).default([]),
  referencias: z.array(z.object({ id: z.string(), reconhece: z.string() })).default([]),
  logoTrocado: z.array(ReviewTestSchema).default([]),
  textosSemLogo: z.array(ReviewTestSchema).default([]),
  maisFraco: z.object({ secao: z.string(), porque: z.string(), sugestao: z.string() }).optional(),
  avisos: z.array(z.string()).default([]),
  confirmadaEm: text,
  nota: text,
  /** Por que a semelhança apontada não vale, nas palavras do usuário. Vai para o resumo como "não verificado". */
  contestacao: text,
});
export type Review = z.infer<typeof ReviewSchema>;

export const TASTE_VERDICT_KINDS = ["aprovado", "reprovado", "so-uma-loja"] as const;

/** Uma imagem nova (passo 6 da skill-lime): numeração, arquivo e tamanho são do servidor; cena e canto livre, da IA. */
export const ImagePromptSchema = z.object({
  /** 1, 2, 3… na ordem da página. */
  n: z.number().int().positive(),
  secao: z.string(),
  bloco: z.string(),
  arquivo: z.string(),
  orientacao: z.enum(["horizontal", "quadrada"]),
  proporcao: z.enum(["3:2", "2:1", "1:1"]),
  largura: z.number().int().positive(),
  altura: z.number().int().positive(),
  /** P* da identidade para anexar no ChatGPT (produto fiel). */
  foto: text,
  fotoUrl: text,
  cena: z.string(),
  cantoLivre: z.string(),
});
export type ImagePrompt = z.infer<typeof ImagePromptSchema>;

export const ImagePromptsSchema = z.object({
  /** Estilo comum, já com a paleta medida e o fecho fixo. */
  estilo: z.string(),
  imagens: z.array(ImagePromptSchema),
});
export type ImagePrompts = z.infer<typeof ImagePromptsSchema>;

export const SummaryVerdictSchema = z.object({
  /** Id do TasteVerdict gravado (só estes podem ser removidos por esta proposta). */
  id: z.string(),
  kind: z.enum(TASTE_VERDICT_KINDS),
  principle: z.string(),
  reason: z.string(),
  em: z.string(),
});
export type SummaryVerdict = z.infer<typeof SummaryVerdictSchema>;

/** Resumo da entrega (passo 7 da skill-lime, notas/resumo.md). Preenchido na etapa de entrega. */
export const SummarySchema = z.object({
  /** `proposalPlanHash` da home de onde saiu: outro carimbo deixa o resumo obsoleto. */
  homeStamp: z.string(),
  /** Sha do documento compilado: ajuste no editor depois do resumo só avisa. */
  homeHash: text,
  geradoEm: z.string(),
  /** Seções ligadas, na ordem da home, com o recurso do Lime. */
  estrutura: z.array(z.object({ secao: z.string(), recurso: z.string(), titulo: text })),
  paleta: z.array(z.object({ id: text, hex: z.string(), papel: z.string() })),
  fonte: z.object({ titulo: text, texto: text, motivo: text }),
  /** Ordem sugerida do menu e categorias que a proposta usa e a loja não tem. */
  menu: z.object({ ordem: z.array(z.string()), criar: z.array(z.string()) }),
  /** Só as que precisam de confirmação: em conflito ou com uma fonte só. */
  promessas: z.array(z.object({ tipo: z.enum(PROMISE_TYPES), situacao: z.enum(["uma-fonte", "conflito"]), decisao: text })),
  naoVerificado: z.array(z.string()),
  promptsImagem: ImagePromptsSchema.optional(),
  vereditos: z.array(SummaryVerdictSchema).default([]),
  concluidaEm: text,
});
export type Summary = z.infer<typeof SummarySchema>;
