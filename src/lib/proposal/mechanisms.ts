/**
 * Vocabulário fechado de mecanismos de bloco (skill-lime, scripts/comum.py).
 * Um bloco HTML do plano precisa usar um destes nomes, ou "novo:<descrição>" com `parecido_com`.
 * Mudar o nome de um mecanismo para escapar da trava anti-repetição é proibido pela skill.
 */
export const MECHANISMS = {
  "navegar-categoria": "escolher por categoria, linha, estilo, peça, ambiente, missão, público ou ocasião",
  "escolher-cor": "trocar cor, tom ou material de um modelo ou da lista",
  condicoes: "faixa de benefícios (parcelas, Pix, troca, envio)",
  "regra-promocao": "explicar a regra de uma campanha ou cupom",
  "produto-em-foco": "um produto ou linha com ficha, pontos ou medidas",
  "colecao-em-foco": "uma linha ou coleção apresentada com foto e chamada",
  "explicar-material": "comparar ou explicar material, cuidado, tecido",
  "guia-medida": "numeração, tamanho, medida",
  passos: "passo a passo de compra, encomenda ou cadastro",
  "look-completo": "look com peças clicáveis ou montado",
  complementos: "acessórios que completam o produto",
  videos: "vídeos da loja",
  instagram: "perfil, legendas ou fotos do Instagram",
  "prova-social": "avaliações ou depoimentos",
  "historia-marca": "quem faz, desde quando, origem",
  "loja-fisica": "endereço, horário, visita, WhatsApp",
  atacado: "compra no atacado, revenda, lead",
  lema: "frase ou número gigante",
  "abertura-html": "abertura feita em Conteúdo HTML",
} as const;

export type MechanismId = keyof typeof MECHANISMS;

export const MECHANISM_IDS = Object.keys(MECHANISMS) as MechanismId[];

export function isMechanism(value: string): value is MechanismId {
  return Object.prototype.hasOwnProperty.call(MECHANISMS, value);
}

/** Mecanismos que só entram com pedido explícito do usuário (frase real em `autorizado`). */
export const NEEDS_USER_REQUEST: Partial<Record<MechanismId, string>> = {
  "navegar-categoria": "o menu já faz isso",
  condicoes: "o Banner Tarja e a tarja já fazem isso",
};

/** Tipos de bloco aceitos no plano. Só `html` passa pelas travas de mecanismo. */
export const PLAN_BLOCK_TYPES = ["html", "lista", "banner", "beneficios", "newsletter"] as const;
export type PlanBlockType = (typeof PLAN_BLOCK_TYPES)[number];
