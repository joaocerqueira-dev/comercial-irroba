/**
 * Capturas das três aberturas numa só vaga do navegador, com prazo próprio: quando o prazo
 * acaba, as que faltam ficam sem captura e as aberturas valem assim mesmo. Só o cancelamento
 * do usuário descarta tudo.
 */
import { BrowserBusyError, withBrowserSlot } from "@/lib/net/rate-limit";
import type { Opening } from "./schemas";

export interface CaptureOpeningsOptions {
  /** Cancelamento do usuário: interrompe e propaga o erro (nada é salvo). */
  userSignal: AbortSignal;
  /** Prazo das capturas (inclui a espera pela vaga do navegador). */
  deadlineMs: number;
  /** Espera máxima pela vaga do navegador. */
  slotWaitMs: number;
  /** Captura uma abertura e devolve os caminhos [1440, 390]. */
  capture: (opening: Opening, signal: AbortSignal) => Promise<string[]>;
}

/** Preenche `capturas` e `avisos` de cada abertura; devolve os avisos gerais (tempo, navegador ocupado). */
export async function captureOpenings(opcoes: Opening[], opts: CaptureOpeningsOptions): Promise<string[]> {
  const { userSignal } = opts;
  const signal = AbortSignal.any([userSignal, AbortSignal.timeout(Math.max(1, opts.deadlineMs))]);
  const avisos: string[] = [];
  /** Cancelado pelo usuário propaga; prazo esgotado só para de capturar. */
  const expired = () => {
    userSignal.throwIfAborted();
    return signal.aborted;
  };
  try {
    await withBrowserSlot(
      async () => {
        for (const o of opcoes) {
          if (expired()) break;
          try {
            o.capturas = await opts.capture(o, signal);
          } catch (err) {
            if (expired()) break;
            console.error(`[aberturas] captura ${o.id} falhou:`, err instanceof Error ? err.message.split("\n")[0] : err);
            o.avisos.push("A captura desta abertura falhou");
          }
        }
      },
      { signal, timeoutMs: opts.slotWaitMs },
    );
  } catch (err) {
    userSignal.throwIfAborted();
    // Navegador ocupado: as aberturas valem sem as capturas, e dá para gerar de novo depois
    if (err instanceof BrowserBusyError) avisos.push(err.message);
    else if (!signal.aborted) throw err;
  }
  if (signal.aborted) {
    const sem = opcoes.filter((o) => !o.capturas.length).map((o) => o.id);
    for (const o of opcoes) if (!o.capturas.length) o.avisos.push("Sem captura: as capturas passaram do tempo");
    if (sem.length) avisos.push(`As capturas passaram do tempo: abertura ${sem.join(", ")} sem captura. As aberturas foram salvas; gere de novo para ter as fotos.`);
  }
  return avisos;
}
