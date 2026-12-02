/**
 * Resumo da entrega e prompts de imagem em Markdown (skill-lime: referencias/entrega.md e
 * referencias/prompts-imagem.md). Só texto, sem servidor: a tela usa para copiar e baixar.
 */
import type { ImagePrompts, Summary } from "./schemas";

const PROMISE_NAMES: Record<Summary["promessas"][number]["tipo"], string> = { frete: "Frete", parcelas: "Parcelamento", pix: "Pix", cupom: "Cupom" };
const SITUATION: Record<Summary["promessas"][number]["situacao"], string> = {
  conflito: "não bate entre as páginas",
  "uma-fonte": "só aparece em um lugar",
};

const pad = (n: number) => String(n).padStart(2, "0");
const line = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** Nome de arquivo seguro para o download. */
export function markdownFileName(kind: "resumo" | "prompts", loja: string): string {
  const base = line(loja).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "proposta";
  return kind === "resumo" ? `Resumo - ${base}.md` : `Prompts das imagens (ChatGPT) - ${base}.md`;
}

/** O arquivo de prompts no formato exato de prompts-imagem.md. */
export function formatImagePrompts(prompts: ImagePrompts, loja: string): string {
  const n = prompts.imagens.length;
  const out = [
    `# Prompts das imagens · ${line(loja)}`,
    "",
    `São ${n} ${n === 1 ? "imagem" : "imagens"}. Gere cada uma no ChatGPT, salve em JPG com o nome indicado e envie ao painel no lugar da foto provisória do bloco.`,
    "",
    "Dica: para o produto sair fiel, anexe no ChatGPT a foto real indicada em cada imagem junto com o prompt.",
    "",
    "## Estilo comum (cole no início de todos os prompts)",
    "",
    `> ${line(prompts.estilo)}`,
  ];
  for (const img of prompts.imagens) {
    out.push(
      "",
      `## ${pad(img.n)} · ${line(img.bloco)} — \`${img.arquivo}\` · ${img.orientacao} ${img.proporcao} (${img.largura} × ${img.altura})`,
      "",
      `> [estilo comum] ${line(img.cena)} ${line(img.cantoLivre)}`.trimEnd(),
    );
    if (img.fotoUrl) out.push("", `Foto real para anexar (${img.foto}): ${img.fotoUrl}`);
  }
  return `${out.join("\n")}\n`;
}

/** notas/resumo.md: o resumo final curto da entrega. */
export function formatSummaryMarkdown(summary: Summary, loja: string): string {
  const out: string[] = [`# Resumo da proposta · ${line(loja)}`, ""];

  out.push("## Estrutura da home", "");
  summary.estrutura.forEach((s, i) => out.push(`${i + 1}. ${line(s.titulo) || s.secao} · ${s.recurso}`));
  if (!summary.estrutura.length) out.push("(nenhuma seção ligada)");

  out.push("", "## Paleta e fonte", "");
  for (const c of summary.paleta) out.push(`- ${c.papel}: ${c.hex}${c.id ? ` (${c.id})` : ""}`);
  const { titulo, texto, motivo } = summary.fonte;
  if (titulo || texto) out.push(`- Fonte: ${[titulo && `títulos em ${titulo}`, texto && `textos em ${texto}`].filter(Boolean).join(", ")}`);
  if (motivo) out.push(`- Por quê: ${line(motivo)}`);

  out.push("", "## Menu", "");
  out.push(summary.menu.ordem.length ? `Ordem sugerida: ${summary.menu.ordem.join(" · ")}` : "Ordem sugerida: a mesma da loja.");
  if (summary.menu.criar.length) out.push(`Categorias que a proposta usa e precisam ser criadas: ${summary.menu.criar.join(", ")}`);

  out.push("", "## Promessas comerciais para confirmar", "");
  if (!summary.promessas.length) out.push("Nenhuma: as promessas usadas bateram entre as páginas.");
  for (const p of summary.promessas) {
    out.push(`- ${PROMISE_NAMES[p.tipo]} ${SITUATION[p.situacao]}. ${p.decisao ? `Usado até a confirmação: ${line(p.decisao)}` : "Nada foi decidido: confirme antes de usar."}`);
  }

  out.push("", "## O que não foi verificado", "");
  for (const item of summary.naoVerificado) out.push(`- ${line(item)}`);

  if (summary.promptsImagem?.imagens.length) {
    out.push("", "## Imagens novas", "");
    out.push(`${summary.promptsImagem.imagens.length} prompt(s) de imagem no arquivo "Prompts das imagens (ChatGPT)".`);
  }
  return `${out.join("\n")}\n`;
}
