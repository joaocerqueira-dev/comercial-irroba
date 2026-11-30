export type SendEvent = (event: string, data: Record<string, unknown>) => void;

/** Resposta SSE: `run` envia eventos; cliente que desconecta não derruba o trabalho. */
export function eventStreamResponse(run: (send: SendEvent) => Promise<void>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;
      const send: SendEvent = (event, data) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };
      try {
        await run(send);
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          // stream já fechado pelo cliente
        }
      }
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" },
  });
}
