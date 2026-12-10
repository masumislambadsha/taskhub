import type { HelpStreamEvent } from "./answer";

/** One Server-Sent Event: `event: <type>` and one `data:` line of JSON (the event's fields without `type`). */
export function sseFrame(event: HelpStreamEvent): string {
  const { type, ...data } = event;
  return `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
}

/** Headers of the stream: never cached, never buffered by Nginx (`X-Accel-Buffering`), connection kept for the stream. */
export const SSE_HEADERS = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-store, no-transform",
  "X-Accel-Buffering": "no",
  Connection: "keep-alive",
} as const;

/**
 * Turns the answer events into a response body. `req.signal` aborting (the client went away) or the body being cancelled
 * stops the generator, which aborts the request to the model.
 */
export function sseBody(events: AsyncGenerator<HelpStreamEvent>): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      // Opens the response at once so a proxy forwards the headers before the first word.
      controller.enqueue(encoder.encode(": open\n\n"));
    },
    async pull(controller) {
      try {
        const { value, done } = await events.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(sseFrame(value)));
      } catch {
        // The generator turns failures into an `error` event; anything that still escapes ends the stream with one.
        controller.enqueue(encoder.encode(sseFrame({ type: "error", code: "AI_FAILED" })));
        controller.close();
      }
    },
    async cancel() {
      await events.return(undefined);
    },
  });
}
