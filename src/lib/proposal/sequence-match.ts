/**
 * Port de `difflib.SequenceMatcher(None, a, b).ratio()` do Python (Ratcliff/Obershelp).
 * As travas da skill Lime foram calibradas com esse número (ex.: SIMILAR = 0,62), então
 * a conta precisa ser a mesma. Sem heurística de "junk": o difflib só a liga com 200+ itens,
 * e as sequências comparadas aqui (ordem da home, forma de um bloco) são curtas.
 */
export function sequenceRatio<T>(a: readonly T[] | string, b: readonly T[] | string): number {
  const sa = typeof a === "string" ? Array.from(a) : a;
  const sb = typeof b === "string" ? Array.from(b) : b;
  const total = sa.length + sb.length;
  if (total === 0) return 1;
  return (2 * countMatches(sa as readonly unknown[], sb as readonly unknown[])) / total;
}

function countMatches(a: readonly unknown[], b: readonly unknown[]): number {
  const b2j = new Map<unknown, number[]>();
  b.forEach((x, j) => {
    const list = b2j.get(x);
    if (list) list.push(j);
    else b2j.set(x, [j]);
  });

  let matched = 0;
  const queue: Array<[number, number, number, number]> = [[0, a.length, 0, b.length]];
  while (queue.length) {
    const [alo, ahi, blo, bhi] = queue.pop()!;
    const [i, j, k] = longestMatch(a, b2j, alo, ahi, blo, bhi);
    if (!k) continue;
    matched += k;
    if (alo < i && blo < j) queue.push([alo, i, blo, j]);
    if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
  }
  return matched;
}

function longestMatch(
  a: readonly unknown[],
  b2j: Map<unknown, number[]>,
  alo: number,
  ahi: number,
  blo: number,
  bhi: number,
): [number, number, number] {
  let besti = alo;
  let bestj = blo;
  let bestsize = 0;
  let j2len = new Map<number, number>();
  for (let i = alo; i < ahi; i++) {
    const next = new Map<number, number>();
    for (const j of b2j.get(a[i]) ?? []) {
      if (j < blo) continue;
      if (j >= bhi) break;
      const k = (j2len.get(j - 1) ?? 0) + 1;
      next.set(j, k);
      if (k > bestsize) {
        besti = i - k + 1;
        bestj = j - k + 1;
        bestsize = k;
      }
    }
    j2len = next;
  }
  return [besti, bestj, bestsize];
}
