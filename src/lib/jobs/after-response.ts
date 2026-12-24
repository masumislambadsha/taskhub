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

/** Does one event's work after the response, when there is no queue to put it in. What fails or is lost, the next run finds. */
export function runAfterResponse(job: EventJobName, id: string, delayMs = 0): boolean {
  return later({ job, id }, async () => {
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
    const { runEventJob } = await import("./ai");
    await runEventJob(job, id);
  });
}

/** For tests: forget when this process last looked. */
export function resetLookTimer(): void {
  nextLookAt = 0;
}
