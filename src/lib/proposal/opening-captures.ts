/**
 * Capturas numa só vaga do navegador, em sequência e com prazo próprio: quando o prazo acaba,
 * o que já foi capturado fica e o resto sai sem captura. Só o cancelamento do usuário descarta tudo.
 * Usado pelas três aberturas e pela conferência da home.
 */
import { BrowserBusyError, withBrowserSlot } from "@/lib/net/rate-limit";
import type { Opening } from "./schemas";

export interface CaptureSequenceOptions<T> {
  /** Cancelamento do usuário: interrompe e propaga o erro (nada é salvo). */
  userSignal: AbortSignal;
  /** Prazo das capturas (inclui a espera pela vaga do navegador). */
  deadlineMs: number;
  /** Espera máxima pela vaga do navegador. */
  slotWaitMs: number;
  /** Captura um item; o resultado fica com quem chama (no item ou num mapa). */
  capture: (item: T, signal: AbortSignal) => Promise<void>;
  /** A captura deste item falhou por outro motivo que não o prazo. */
  onFailure?: (item: T) => void;
  /** Prefixo dos logs. */
  label?: string;
}

export interface CaptureSequenceResult<T> {
  /** Itens capturados, na ordem. */
  feitos: T[];
  /** Itens que não chegaram a ser capturados (prazo, navegador ocupado ou falha). */
  pendentes: T[];
  /** O prazo das capturas acabou. */
  expirou: boolean;
  /** Avisos gerais (navegador ocupado). */
  avisos: string[];
}

export async function captureSequence<T>(items: ReadonlyArray<T>, opts: CaptureSequenceOptions<T>): Promise<CaptureSequenceResult<T>> {
  const { userSignal } = opts;
  const signal = AbortSignal.any([userSignal, AbortSignal.timeout(Math.max(1, opts.deadlineMs))]);
  const feitos: T[] = [];
  const avisos: string[] = [];
  /** Cancelado pelo usuário propaga; prazo esgotado só para de capturar. */
  const expired = () => {
    userSignal.throwIfAborted();
    return signal.aborted;
  };
  try {
    await withBrowserSlot(
      async () => {
        for (const item of items) {
          if (expired()) break;
          try {
            await opts.capture(item, signal);
            feitos.push(item);
          } catch (err) {
            if (expired()) break;
            console.error(`[${opts.label ?? "capturas"}] captura falhou:`, err instanceof Error ? err.message.split("\n")[0] : err);
            opts.onFailure?.(item);
          }
        }
      },
      { signal, timeoutMs: opts.slotWaitMs },
    );
  } catch (err) {
    userSignal.throwIfAborted();
    // Navegador ocupado: o resultado vale sem as capturas, e dá para tentar de novo depois
    if (err instanceof BrowserBusyError) avisos.push(err.message);
    else if (!signal.aborted) throw err;
  }
  return { feitos, pendentes: items.filter((i) => !feitos.includes(i)), expirou: signal.aborted, avisos };
}

export interface CaptureOpeningsOptions extends Omit<CaptureSequenceOptions<Opening>, "capture" | "onFailure" | "label"> {
  /** Captura uma abertura e devolve os caminhos [1440, 390]. */
  capture: (opening: Opening, signal: AbortSignal) => Promise<string[]>;
}

/** Preenche `capturas` e `avisos` de cada abertura; devolve os avisos gerais (tempo, navegador ocupado). */
export async function captureOpenings(opcoes: Opening[], opts: CaptureOpeningsOptions): Promise<string[]> {
  const result = await captureSequence(opcoes, {
    ...opts,
    label: "aberturas",
    capture: async (o, signal) => {
      o.capturas = await opts.capture(o, signal);
    },
    onFailure: (o) => o.avisos.push("A captura desta abertura falhou"),
  });
  const avisos = [...result.avisos];
  if (result.expirou) {
    const sem = opcoes.filter((o) => !o.capturas.length).map((o) => o.id);
    for (const o of opcoes) if (!o.capturas.length) o.avisos.push("Sem captura: as capturas passaram do tempo");
    if (sem.length) avisos.push(`As capturas passaram do tempo: abertura ${sem.join(", ")} sem captura. As aberturas foram salvas; gere de novo para ter as fotos.`);
  }
  return avisos;
}
