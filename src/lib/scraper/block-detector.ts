/**
 * Reconhece quando a loja devolveu uma página de bloqueio (WAF, desafio anti-bot, captcha)
 * em vez da vitrine. A extração não tenta contornar: só deixa de tratar essa página como
 * se fosse a loja e avisa o motivo.
 */

/** Páginas de bloqueio são curtas; uma vitrine real passa disso com folga. */
const MAX_BLOCK_PAGE_BYTES = 60_000;

const BLOCK_RULES: Array<{ test: RegExp; reason: string }> = [
  {
    // Cloudflare: "Just a moment..." / "Attention Required!" / desafio JS
    test: /<title>\s*(?:just a moment\.{0,3}|attention required!?[^<]*cloudflare[^<]*|um momento\.{0,3})\s*<\/title>|cf-browser-verification|\/cdn-cgi\/challenge-platform\/|cf-chl-(?:bypass|widget|opt)/i,
    reason: "proteção anti-bot da Cloudflare (desafio de verificação)",
  },
  {
    test: /captcha-delivery\.com|geo\.captcha-delivery|<title>[^<]*(?:captcha|are you a robot|você é um robô)[^<]*<\/title>/i,
    reason: "verificação de captcha",
  },
  {
    // Loja Integrada (Varnish): "Acesso Bloqueado" / "Seu request foi bloqueado por segurança"
    test: /<title>\s*(?:acesso (?:bloqueado|negado)|access denied|forbidden|request blocked|blocked)\s*<\/title>|seu request foi bloqueado|request (?:was|has been) blocked|you have been blocked/i,
    reason: "firewall da loja (página \"Acesso bloqueado\")",
  },
];

/**
 * Retorna o motivo (texto curto em português) quando o HTML é uma página de bloqueio,
 * ou null quando parece a loja. `status` é o HTTP da resposta, quando conhecido.
 */
export function detectAccessBlock(html: string, status?: number): string | null {
  if (!html) {
    return status === 403 || status === 429 ? `a loja recusou o acesso (HTTP ${status})` : null;
  }
  // Vitrine grande não é página de bloqueio, mesmo citando "captcha" em algum script
  if (html.length > MAX_BLOCK_PAGE_BYTES) return null;
  for (const rule of BLOCK_RULES) {
    if (rule.test.test(html)) return status ? `${rule.reason}, HTTP ${status}` : rule.reason;
  }
  if (status === 403 || status === 429) return `a loja recusou o acesso (HTTP ${status})`;
  return null;
}

/** Aviso mostrado na proposta quando a loja bloqueou a leitura. */
export function buildBlockedWarning(reason: string, partial: boolean): string {
  return partial
    ? `A loja bloqueou parte da leitura automática (${reason}); usamos o que foi possível ler.`
    : `A loja bloqueou a leitura automática (${reason}); não foi possível ler produtos nem imagens. Tente de novo mais tarde ou peça à loja para liberar o acesso.`;
}
