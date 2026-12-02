import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { CAPTURES_DIR } from "./captures";

export interface ShrinkOptions {
  /** Largura máxima (nunca amplia). */
  width?: number;
  /** Altura máxima depois de reduzir a largura. */
  maxHeight?: number;
  /** `true`: corta o que passa de `maxHeight` (fica o topo); `false`: reduz a imagem inteira até caber. */
  crop?: boolean;
  capturesDir?: string;
}

/**
 * Reduz uma captura (caminho público /api/captures/...) para mandar à IA. Só lê dentro de
 * `capturesDir`, pelo nome do arquivo. Arquivo que falta ou não é imagem devolve null.
 */
export async function shrinkCapture(publicPath: string, opts: ShrinkOptions = {}): Promise<Buffer | null> {
  const { width = 700, maxHeight = 4400, crop = false, capturesDir = CAPTURES_DIR } = opts;
  try {
    const buf = await fs.readFile(path.join(capturesDir, path.basename(publicPath)));
    if (!crop) {
      return await sharp(buf).resize({ width, height: maxHeight, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    }
    const { data, info } = await sharp(buf).resize({ width, withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
    const top = sharp(data);
    if (info.height > maxHeight) top.extract({ left: 0, top: 0, width: info.width, height: maxHeight });
    return await top.jpeg({ quality: 70 }).toBuffer();
  } catch {
    return null;
  }
}
