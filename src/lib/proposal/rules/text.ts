/**
 * Texto sem cara de IA (skill-lime, referencias/texto.md e validar_entrega.py).
 * AI_PHRASES alimenta o validador; TEXT_RULES_PROMPT vai para os prompts que escrevem copy.
 */

export const AI_PHRASES: ReadonlyArray<[RegExp, string]> = [
  [/\bdescubra\b/i, '"descubra"'],
  [/\bexplore\b/i, '"explore"'],
  [/\beleve\b/i, '"eleve"'],
  [/\btransforme\b/i, '"transforme"'],
  [/\bdesperte\b/i, '"desperte"'],
  [/\bmergulhe\b/i, '"mergulhe"'],
  [/\bpermita-se\b/i, '"permita-se"'],
  [/\bmais (do )?que (um|uma)\b/i, '"mais que um/uma"'],
  [/\bnão é (só|apenas)\b/i, '"não é só"'],
  [/\bpensad[oa]s? (para|em cada)\b/i, '"pensado para/em cada"'],
  [/\bfeit[oa]s? para você\b/i, '"feito para você"'],
  [/\bincompar[aá]vel\b/i, '"incomparável"'],
  [/\bpeças únicas\b/i, '"peças únicas"'],
  [/\bsimples assim\b/i, '"simples assim"'],
  [/\bsaiba mais\b/i, '"saiba mais"'],
  [/\bclique aqui\b/i, '"clique aqui"'],
];

export const TEXT_RULES_PROMPT = `TEXTO (sem cara de IA):
- Escreva com as palavras que a loja já usa (frases do banco de voz). Sem frase real, use um rótulo simples e concreto ("Botas de couro", "Mais vendidos da semana").
- Teste: daria para pôr este título na home de outra loja do mesmo segmento? Se sim, reescreva com um fato desta loja (produto, número, cidade, nome de linha).
- Proibido: "Não é só X, é Y" / "Mais que X"; pergunta retórica de abertura; tríade de adjetivos; verbos de catálogo de IA (descubra, explore, eleve, transforme, desperte, mergulhe, permita-se); superlativo vazio ("qualidade incomparável", "peças únicas"); "feito para você" / "pensado em cada detalhe"; frase de efeito de fecho ("Simples assim."); travessão como conectivo; rótulo em caixa alta acima de cada título; pontos médios como enfeite ("A · B · C"); seta colada no botão ("Ver mais →"); "saiba mais" e "clique aqui".
- Botão diz exatamente o que acontece ("Ver botas de couro"). Exclamação e emoji só se a loja usa, no máximo um por bloco.
- Nome de produto, nome de linha, slogan e textos legais ficam exatamente como a loja escreve.`;
