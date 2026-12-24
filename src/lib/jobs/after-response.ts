import { after } from "next/server";
import { logger } from "@/lib/logger";
import { inlineJobsEnabled } from "./enabled";
import type { EventJobName } from "./events";

/**
 * How a request starts background work in an app without a worker process. The work runs through `after()`: the response
 * has been sent, so the visitor does not wait, and nothing that goes wrong in it can reach them. The job code itself is
 * only loaded when there is something to do.
 */

/** One process asks the database at most this often whether a run is due. */
export const LOOK_EVERY_MS = 60_000;
let nextLookAt = 0;

/** Registers work for after the response. False when there is no request to attach it to (a script, a test, a build). */
function later(what: Record<string, unknown>, work: () => Promise<unknown>): boolean {
  if (!inlineJobsEnabled() || process.env.NEXT_PHASE === "phase-production-build") return false;
  try {
    after(async () => {
      try {
        await work();
      } catch (err) {
        logger.warn({ err, ...what }, "background work after a response failed; a later run tries again");
      }
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Call it on paths that are requested all the time: every page (the root layout) and the calls that open pages repeat.
 * Costs a comparison of two numbers on nearly every request.
 */
export function startDueJobs(now = Date.now()): void {
  if (now < nextLookAt) return;
  nextLookAt = now + LOOK_EVERY_MS;
  later({ job: "sweep" }, async () => {
    const { runDueJobs } = await import("./runner");
    await runDueJobs({ trigger: "request" });
  });
}

/** Pieces of event work that may wait in one process. A bulk post makes 500 at once; the next run does what is over. */
export const MAX_WAITING = 10;
let waiting = 0;
let line: Promise<unknown> = Promise.resolve();

/**
 * Does one event's work after the response, when there is no queue to put it in: one piece at a time in each process, not
 * before `delayMs` has passed. False when it was not taken. What fails, is lost or was not taken, the next run finds.
 */
export function runAfterResponse(job: EventJobName, id: string, delayMs = 0): boolean {
  if (waiting >= MAX_WAITING) return false;
  const notBefore = Date.now() + delayMs;
  const taken = later({ job, id }, () => {
    const work = line.then(async () => {
      const wait = notBefore - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      const { runEventJob } = await import("./ai");
      await runEventJob(job, id);
    });
    line = work.catch(() => undefined).finally(() => waiting--);
    return work;
  });
  if (taken) waiting++;
  return taken;
}

/** For tests: forget when this process last looked, and what was waiting. */
export function resetAfterResponse(): void {
  nextLookAt = 0;
  waiting = 0;
  line = Promise.resolve();
}
