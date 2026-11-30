import { readEventStream } from "@/lib/sse/readEventStream";
import type { WorkflowView } from "./types";

export interface StreamProgress {
  message: string;
  progress: number;
}

/** Roda uma etapa longa (SSE) e devolve o estado final. Erro vira exceção com a mensagem do servidor. */
export async function runStream(
  url: string,
  body: unknown,
  opts: { signal: AbortSignal; onProgress: (p: StreamProgress) => void; onWarning: (message: string) => void },
): Promise<WorkflowView> {
  const res = await fetch(url, {
    method: "POST",
    signal: opts.signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error ?? "Não foi possível começar.");
  let view: WorkflowView | null = null;
  await readEventStream(res.body, ({ event, data }) => {
    if (event === "progress") opts.onProgress({ message: String(data.message), progress: Number(data.progress) || 0 });
    if (event === "warning") opts.onWarning(String(data.message));
    if (event === "error") throw new Error(String(data.message));
    if (event !== "done") return false;
    view = data as unknown as WorkflowView;
    return true;
  });
  return view!;
}
