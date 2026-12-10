// @vitest-environment node
import { describe, expect, it } from "vitest";
import { applyHelpEvent, parseSse, shouldFallBack, type HelpEventIn, type HelpTurn } from "./stream-client";
import { sseFrame } from "./sse";

const body = (...pieces: string[]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of pieces) c.enqueue(new TextEncoder().encode(p));
      c.close();
    },
  });
const read = async (b: ReadableStream<Uint8Array>) => {
  const out = [];
  for await (const e of parseSse(b)) out.push(e);
  return out;
};
const turn: HelpTurn = { question: "q", text: "", declined: false, citations: [], streaming: true };

describe("parseSse", () => {
  it("reads what the server writes, across chunk boundaries, skipping the opening comment", async () => {
    const wire = ": open\n\n" + sseFrame({ type: "delta", text: "Bangla: উত্তর" }) + sseFrame({ type: "done", text: "x", declined: false, usage: { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0 } });
    const cut = wire.indexOf("উ") + 1; // inside a multi-byte word, on a character boundary of the string but not of a frame
    const events = await read(body(wire.slice(0, cut), wire.slice(cut)));
    expect(events.map((e) => e.event)).toEqual(["delta", "done"]);
    expect(events[0].data).toEqual({ text: "Bangla: উত্তর" });
  });
  it("handles CRLF and a final frame without the closing blank line being cut off", async () => {
    expect(await read(body('event: delta\r\ndata: {"text":"a"}\r\n\r\n', 'event: error\ndata: {"code":"AI_FAILED"}\n\n'))).toEqual([
      { event: "delta", data: { text: "a" } },
      { event: "error", data: { code: "AI_FAILED" } },
    ]);
  });
});

describe("applyHelpEvent", () => {
  const run = (...evs: HelpEventIn[]) => evs.reduce(applyHelpEvent, turn);
  it("appends deltas in order, sets citations, and the done text replaces what was shown", () => {
    const t = run({ event: "delta", data: { text: "The min" } }, { event: "delta", data: { text: "imum" } }, { event: "citations", data: { citations: [{ docSlug: "w", docTitle: "W", heading: "H", href: "/help/w#h" }] } });
    expect(t).toMatchObject({ text: "The minimum", streaming: true });
    expect(t.citations).toHaveLength(1);
    expect(applyHelpEvent(t, { event: "done", data: { text: "The minimum is 200.", declined: false } })).toMatchObject({ text: "The minimum is 200.", streaming: false, declined: false });
  });
  it("reset clears the text; a declined done replaces an ungrounded answer and drops citations", () => {
    expect(run({ event: "delta", data: { text: "Let me look." } }, { event: "reset", data: {} }).text).toBe("");
    const t = run({ event: "delta", data: { text: "Paris." } }, { event: "done", data: { text: "I could not find that.", declined: true } });
    expect(t).toMatchObject({ text: "I could not find that.", declined: true, citations: [] });
  });
  it("an error keeps the partial text and the code", () => {
    expect(run({ event: "delta", data: { text: "part" } }, { event: "error", data: { code: "AI_FAILED" } })).toMatchObject({ text: "part", error: "AI_FAILED", streaming: false });
  });
});

describe("shouldFallBack", () => {
  const res = (status: number, type: string | null, hasBody = true) => ({ status, headers: new Headers(type ? { "content-type": type } : {}), body: hasBody ? ({} as ReadableStream) : null });
  it("falls back when the stream route is missing or the answer is not an event stream, not on real API errors", () => {
    expect(shouldFallBack(res(200, "text/event-stream; charset=utf-8"))).toBe(false);
    expect(shouldFallBack(res(404, "text/html"))).toBe(true);
    expect(shouldFallBack(res(200, "text/html"))).toBe(true);
    expect(shouldFallBack(res(200, "text/event-stream", false))).toBe(true);
    for (const status of [400, 401, 429, 502, 503]) expect(shouldFallBack(res(status, "application/json"))).toBe(false);
  });
});
