import type { StoreBlueprint } from "@/lib/types/blueprint";

/** Caminho de um campo dentro do blueprint (ex.: ["visualOverrides", "header", "home", "menu", "opacity"]). */
export type BpPath = readonly (string | number)[];

export function getAt(obj: unknown, path: BpPath): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
  }
  return cur;
}

/** Cópia imutável de `obj` com `value` em `path` (cria objetos intermediários que faltarem). */
export function setAt<T>(obj: T, path: BpPath, value: unknown): T {
  if (path.length === 0) return value as T;
  const [head, ...rest] = path;
  const source = (obj && typeof obj === "object" ? obj : {}) as Record<string | number, unknown>;
  const clone: Record<string | number, unknown> = Array.isArray(source)
    ? ([...source] as unknown as Record<string | number, unknown>)
    : { ...source };
  clone[head as string | number] = setAt(source[head as string | number], rest, value);
  return clone as T;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a && b && typeof a === "object" && typeof b === "object") return JSON.stringify(a) === JSON.stringify(b);
  return false;
}

/**
 * Liga os campos do editor de tema ao blueprint: lê o valor, grava e oferece o "desfazer"
 * (volta ao último valor salvo, `baselineBp`) só quando o campo mudou.
 */
export function createBinding(
  bp: StoreBlueprint,
  baselineBp: StoreBlueprint | undefined,
  onUpdateBp: (updater: (prev: StoreBlueprint) => StoreBlueprint) => void
) {
  return {
    get<T>(path: BpPath): T {
      return getAt(bp, path) as T;
    },
    set(path: BpPath, value: unknown) {
      onUpdateBp((prev) => setAt(prev, path, value));
    },
    /** Função de desfazer, ou undefined se o valor é o salvo (ou não há valor salvo). */
    undo(path: BpPath): (() => void) | undefined {
      if (!baselineBp) return undefined;
      const saved = getAt(baselineBp, path);
      if (saved === undefined || sameValue(getAt(bp, path), saved)) return undefined;
      return () => onUpdateBp((prev) => setAt(prev, path, saved));
    },
  };
}

export type Binding = ReturnType<typeof createBinding>;
