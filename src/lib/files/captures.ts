import fs from "node:fs/promises";
import path from "node:path";

export const CAPTURES_DIR = path.join(process.cwd(), "public", "captures");
export const THUMBS_DIR = path.join(CAPTURES_DIR, ".thumbs");
export const THUMB_WIDTHS = [320, 480, 960] as const;

/**
 * Prefixo dos espelhos de imagem de um preview. Usa o slug completo e "--"
 * (o slug nunca contém "--"), então não colide com outros previews.
 */
export function mirrorFilePrefix(slug: string): string {
  return `m-${slug}--`;
}

/** Prefixo antigo (truncado), compartilhado entre versões da mesma loja. */
export function legacyMirrorPrefix(slug: string): string {
  return `m-${slug.slice(0, 18)}-`;
}

/** Nomes de arquivos em /api/captures/ citados em qualquer valor (JSON). */
export function collectCaptureRefs(values: unknown[]): Set<string> {
  const refs = new Set<string>();
  for (const value of values) {
    if (value == null) continue;
    const text = typeof value === "string" ? value : JSON.stringify(value);
    for (const m of text.matchAll(/\/api\/captures\/([A-Za-z0-9._-]+)/g)) {
      refs.add(m[1]);
    }
  }
  return refs;
}

export interface DeleteCapturesOptions {
  /**
   * Arquivos citados por outros previews. Espelhos com prefixo antigo só são
   * apagados se não estiverem aqui; sem este conjunto, são mantidos.
   */
  referencedElsewhere?: Set<string>;
  capturesDir?: string;
}

/**
 * Tamanho do prefixo de id usado nos nomes antigos (`ai-`/`up-`). CUIDs criados no
 * mesmo instante compartilham esses 10 caracteres (timestamp), então o prefixo
 * antigo NÃO é exclusivo de um preview.
 */
export const LEGACY_ID_PREFIX_LENGTH = 10;

/** Prefixo dos arquivos enviados diretamente do computador no Studio (id completo). */
export function uploadFilePrefix(previewId: string): string {
  return `up-${previewId}-`;
}

/** Prefixo das imagens geradas pela IA (id completo). */
export function aiImageFilePrefix(previewId: string): string {
  return `ai-${previewId}-`;
}

/** Prefixos antigos (id truncado) de uploads e imagens de IA; podem ser de outro preview. */
export function legacyIdPrefixes(previewId: string): string[] {
  const short = previewId.slice(0, LEGACY_ID_PREFIX_LENGTH);
  return [`ai-${short}-`, `up-${short}-`];
}

/** Remove arquivos de captura exclusivos de um preview (screenshots, espelhos, uploads e imagens de IA). */
export async function deletePreviewCaptures(
  slug: string,
  previewId: string,
  options: DeleteCapturesOptions = {}
): Promise<number> {
  const capturesDir = options.capturesDir ?? CAPTURES_DIR;
  const thumbsDir = path.join(capturesDir, ".thumbs");
  const exclusivePrefixes = [
    `${slug}.`,
    `${slug}-full.`,
    `${slug}-mobile.`,
    `${slug}-mobile-full.`,
    mirrorFilePrefix(slug),
    aiImageFilePrefix(previewId),
    uploadFilePrefix(previewId),
  ];
  // Prefixos compartilháveis: só apagam o que nenhum outro preview cita
  const legacyPrefixes = [legacyMirrorPrefix(slug), ...legacyIdPrefixes(previewId)];
  const shouldDelete = (original: string): boolean => {
    if (exclusivePrefixes.some((p) => original.startsWith(p))) return true;
    if (legacyPrefixes.some((p) => original.startsWith(p))) {
      return Boolean(options.referencedElsewhere) && !options.referencedElsewhere!.has(original);
    }
    return false;
  };
  let removed = 0;
  for (const dir of [capturesDir, thumbsDir]) {
    let entries: string[] = [];
    try {
      entries = await fs.readdir(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      // miniaturas: "<largura>-<arquivo original>.webp"
      const original = dir === thumbsDir ? name.replace(/^\d+-/, "").replace(/\.webp$/, "") : name;
      if (shouldDelete(original)) {
        await fs.unlink(path.join(dir, name)).then(() => removed++, () => undefined);
      }
    }
  }
  return removed;
}

/** Prefixo das capturas das aberturas da Proposta Lime (`<prefixo><carimbo>-<A|B|C>`). */
export function openingCapturePrefix(previewId: string): string {
  return `${uploadFilePrefix(previewId)}ab-`;
}

/** Prefixo das capturas da conferência da home (`<prefixo><carimbo>-<home|H1..H3>-<1440|390>.jpg`). */
export function reviewCapturePrefix(previewId: string): string {
  return `${uploadFilePrefix(previewId)}cf-`;
}

interface DeleteOwnCapturesOptions {
  capturesDir?: string;
  keep?: ReadonlySet<string>;
}

/**
 * Apaga capturas deste preview citadas em `urls` (e as miniaturas delas): só nomes com o
 * `prefix` e o formato `rest` depois dele, resolvidos dentro de `capturesDir`; o resto é ignorado.
 */
async function deleteOwnCaptures(prefix: string, rest: RegExp, urls: ReadonlyArray<string>, options: DeleteOwnCapturesOptions): Promise<number> {
  const capturesDir = path.resolve(options.capturesDir ?? CAPTURES_DIR);
  const thumbsDir = path.join(capturesDir, ".thumbs");
  const names = new Set<string>();
  for (const url of urls) {
    if (options.keep?.has(url)) continue;
    const m = /^\/api\/captures\/([A-Za-z0-9._-]+)$/.exec(url);
    const name = m?.[1];
    if (!name || !name.startsWith(prefix) || !rest.test(name.slice(prefix.length))) continue;
    const full = path.resolve(capturesDir, name);
    if (path.dirname(full) !== capturesDir) continue;
    names.add(name);
  }
  if (!names.size) return 0;
  let removed = 0;
  for (const name of names) {
    await fs.unlink(path.join(capturesDir, name)).then(() => removed++, () => undefined);
  }
  const thumbs = await fs.readdir(thumbsDir).catch(() => [] as string[]);
  for (const t of thumbs) {
    const original = t.replace(/^\d+-/, "").replace(/\.webp$/, "");
    if (names.has(original)) await fs.unlink(path.join(thumbsDir, t)).catch(() => undefined);
  }
  return removed;
}

/**
 * Apaga as capturas de aberturas antigas deste preview (e as miniaturas delas). Só nomes no
 * formato das aberturas deste preview, resolvidos dentro de `capturesDir`; o resto é ignorado.
 */
export function deleteOpeningCaptures(previewId: string, urls: ReadonlyArray<string>, options: DeleteOwnCapturesOptions = {}): Promise<number> {
  return deleteOwnCaptures(openingCapturePrefix(previewId), /^[a-z0-9]+-[ABC]-\d+\.jpg$/, urls, options);
}

/** Apaga as capturas de uma conferência anterior deste preview, no mesmo molde de `deleteOpeningCaptures`. */
export function deleteReviewCaptures(previewId: string, urls: ReadonlyArray<string>, options: DeleteOwnCapturesOptions = {}): Promise<number> {
  return deleteOwnCaptures(reviewCapturePrefix(previewId), /^[a-z0-9]+-(?:home|H[1-3])-(?:1440|390)\.jpg$/, urls, options);
}

/** Miniatura WebP em cache em disco (gerada sob demanda com sharp). */
export async function getThumbnail(safeName: string, width: number): Promise<Buffer | null> {
  const thumbPath = path.join(THUMBS_DIR, `${width}-${safeName}.webp`);
  try {
    return await fs.readFile(thumbPath);
  } catch {
    // gera abaixo
  }
  try {
    const { default: sharp } = await import("sharp");
    const src = await fs.readFile(path.join(CAPTURES_DIR, safeName));
    const buf = await sharp(src).resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    await fs.mkdir(THUMBS_DIR, { recursive: true });
    await fs.writeFile(thumbPath, buf).catch(() => undefined);
    return buf;
  } catch {
    return null;
  }
}
