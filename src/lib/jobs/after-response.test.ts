// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ after: vi.fn(), runDueJobs: vi.fn(async () => ({ status: "not_due" })), runEventJob: vi.fn(async () => ({})) }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: mocks.after }));
vi.mock("./runner", () => ({ runDueJobs: mocks.runDueJobs }));
vi.mock("./ai", () => ({ runEventJob: mocks.runEventJob }));

import { LOOK_EVERY_MS, MAX_WAITING, resetAfterResponse, runAfterResponse, startDueJobs } from "./after-response";
import { scheduleAiProofCheck, scheduleAiTaskPolicy, scheduleAutoApprove, scheduleDisputeWindow, scheduleEmbedTask, scheduleProofHash, scheduleWorkerPrereview } from "@/lib/queue/auto-approve-queue";

/** Runs what was registered with `after()`, all at once, as Next.js does when the response has been sent. */
async function responseSent() {
  const work = mocks.after.mock.calls.map(([fn]) => fn as () => Promise<void>);
  mocks.after.mockClear();
  await Promise.all(work.map((fn) => fn()));
  return work.length;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.after.mockReset();
  resetAfterResponse();
  process.env.INLINE_JOBS = "1";
});
afterEach(() => {
  for (const k of ["INLINE_JOBS", "REDIS_URL", "NEXT_PHASE", "AI_MODEL", "ANTHROPIC_API_KEY"]) delete process.env[k];
});

describe("starting a run from ordinary requests", () => {
  it("does the work after the response, and looks at most once a minute per process", async () => {
    const t0 = 1_000_000;
    for (const ms of [0, 1, 500, LOOK_EVERY_MS - 1]) startDueJobs(t0 + ms);
    expect(mocks.runDueJobs).not.toHaveBeenCalled(); // nothing happens while the request is being answered
    expect(await responseSent()).toBe(1);
    expect(mocks.runDueJobs).toHaveBeenCalledTimes(1);
    expect(mocks.runDueJobs).toHaveBeenCalledWith({ trigger: "request" });
    startDueJobs(t0 + LOOK_EVERY_MS);
    expect(await responseSent()).toBe(1);
  });

  it("does nothing with REDIS_URL set, when switched off, or while pages are built", async () => {
    process.env.REDIS_URL = "redis://redis:6379";
    startDueJobs();
    delete process.env.REDIS_URL;
    resetAfterResponse();
    process.env.INLINE_JOBS = "0";
    startDueJobs();
    process.env.INLINE_JOBS = "1";
    resetAfterResponse();
    process.env.NEXT_PHASE = "phase-production-build";
    startDueJobs();
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("never makes the request fail: not when there is no request to attach to, and not when the run breaks", async () => {
    mocks.after.mockImplementationOnce(() => {
      throw new Error("`after` was called outside a request scope");
    });
    expect(() => startDueJobs()).not.toThrow();
    mocks.after.mockClear();
    resetAfterResponse();
    startDueJobs();
    mocks.runDueJobs.mockRejectedValueOnce(new Error("MongoDB is down"));
    await expect(responseSent()).resolves.toBe(1);
  });
});

describe("the work that follows an event, without a queue", () => {
  it("runs after the response, for the same item the queue would get", async () => {
    process.env.AI_MODEL = "test-model";
    process.env.ANTHROPIC_API_KEY = "test-key";
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    try {
      expect(await scheduleEmbedTask("t1")).toBe(true);
      expect(await scheduleAiTaskPolicy("t1")).toBe(true);
      expect(await scheduleWorkerPrereview("a1")).toBe(true);
      expect(await scheduleProofHash("s1")).toBe(true);
      expect(await scheduleAiProofCheck("s1")).toBe(true);
      const sent = responseSent();
      await vi.runAllTimersAsync(); // the two proof jobs wait a moment for the image host, as in the queue
      expect(await sent).toBe(5);
    } finally {
      vi.useRealTimers();
    }
    expect(mocks.runEventJob.mock.calls).toEqual([
      ["embed-task", "t1"],
      ["ai-task-policy", "t1"],
      ["ai-worker-prereview", "a1"],
      ["proof-hash", "s1"],
      ["ai-proof-check", "s1"],
    ]);
  });

  it("the AI ones only when AI is configured; the dated ones wait for the background run", async () => {
    expect(await scheduleAiTaskPolicy("t1")).toBe(false);
    expect(await scheduleAiProofCheck("s1")).toBe(false);
    expect(await scheduleWorkerPrereview("a1")).toBe(false);
    expect(await scheduleAutoApprove("s1", new Date())).toBe(false);
    expect(await scheduleDisputeWindow("s1", new Date())).toBe(false);
    expect(mocks.after).not.toHaveBeenCalled();
  });

  it("a bulk post of 500 tasks starts a few, one after the other, and leaves the rest to the next run", async () => {
    let running = 0;
    let most = 0;
    mocks.runEventJob.mockImplementation(async () => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setImmediate(resolve));
      running--;
      return {};
    });
    const taken = await Promise.all(Array.from({ length: 500 }, (_, i) => scheduleEmbedTask(`t${i}`)));
    expect(taken.filter(Boolean)).toHaveLength(MAX_WAITING);
    expect(await responseSent()).toBe(MAX_WAITING);
    expect(mocks.runEventJob).toHaveBeenCalledTimes(MAX_WAITING);
    expect(most).toBe(1);
    // The line is empty again, also after a piece that failed.
    mocks.runEventJob.mockReset();
    mocks.runEventJob.mockRejectedValueOnce(new Error("no such task"));
    expect(await scheduleEmbedTask("a")).toBe(true);
    expect(await scheduleEmbedTask("b")).toBe(true);
    await responseSent();
    expect(mocks.runEventJob.mock.calls).toEqual([["embed-task", "a"], ["embed-task", "b"]]);
  });

  it("is off with the background work, and a failure stays out of the response", async () => {
    process.env.INLINE_JOBS = "0";
    expect(runAfterResponse("embed-task", "t1")).toBe(false);
    process.env.INLINE_JOBS = "1";
    mocks.runEventJob.mockRejectedValueOnce(new Error("no such task"));
    expect(runAfterResponse("embed-task", "t1")).toBe(true);
    await expect(responseSent()).resolves.toBe(1);
  });
});
