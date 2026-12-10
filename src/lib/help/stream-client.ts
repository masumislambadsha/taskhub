/** Browser side of the streamed help answer: reads the SSE body and folds its events into one chat turn. No server imports. */

export interface HelpCitation {
  docSlug: string;
  docTitle: string;
  heading: string;
  href: string;
}

export interface HelpTurn {
  question: string;
  text: string;
  declined: boolean;
  citations: HelpCitation[];
  rated?: boolean;
  /** True while the answer is still arriving. */
  streaming?: boolean;
  /** The reader pressed Stop: `text` is what had arrived. */
  stopped?: boolean;
  /** An error code (error-codes.ts) when the stream failed; `text` is what had arrived before. */
  error?: string;
}

export type HelpEventIn =
  | { event: "delta"; data: { text: string } }
  | { event: "reset"; data: Record<string, never> }
  | { event: "citations"; data: { citations: HelpCitation[] } }
  | { event: "done"; data: { text: string; declined: boolean } }
  | { event: "error"; data: { code: string } };

/** Splits an SSE body into its events. Comments (`: ...`) and unknown fields are skipped; a broken JSON payload throws. */
export async function* parseSse(body: ReadableStream<Uint8Array>): AsyncGenerator<{ event: string; data: unknown }> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buf += decoder.decode(value, { stream: !done });
      const frames = buf.split(/\r?\n\r?\n/);
      buf = done ? "" : (frames.pop() ?? "");
      for (const frame of frames) {
        let event = "message";
        const data: string[] = [];
        for (const line of frame.split(/\r?\n/)) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
        }
        if (data.length) yield { event, data: JSON.parse(data.join("\n")) };
      }
      if (done) return;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Folds one event into the turn. `done` always replaces the text: it is the final answer (and the decline sentence when ungrounded). */
export function applyHelpEvent(turn: HelpTurn, ev: HelpEventIn): HelpTurn {
  switch (ev.event) {
    case "delta":
      return { ...turn, text: turn.text + ev.data.text };
    case "reset":
      return { ...turn, text: "" };
    case "citations":
      return { ...turn, citations: ev.data.citations };
    case "done":
      return { ...turn, text: ev.data.text, declined: ev.data.declined, citations: ev.data.declined ? [] : turn.citations, streaming: false };
    case "error":
      return { ...turn, error: ev.data.code, streaming: false };
  }
}

/** Reasons to use the plain route instead: the stream route does not exist here, or the response is not a stream. */
export function shouldFallBack(res: Pick<Response, "status" | "headers" | "body">): boolean {
  if ([404, 405, 501].includes(res.status)) return true;
  if (!res.body) return true;
  return res.status === 200 && !/^text\/event-stream/.test(res.headers.get("content-type") ?? "");
}
