// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import JobState from "@/models/JobState";
import { startTestDb } from "@/lib/payments/test-utils";

vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
const stepsMock = vi.hoisted(() => ({ list: [] as Array<{ name: string; run: () => Promise<unknown> }> }));
vi.mock("./steps", () => ({
  get WEB_STEPS() {
    return stepsMock.list;
  },
}));

import { GET } from "@/app/api/cron/jobs/route";
import { JOB_MAX_DURATION_S } from "./runner";

const SECRET = "a-long-random-cron-secret";
const call = (authorization?: string) => GET(new NextRequest("http://localhost/api/cron/jobs", { headers: authorization ? { authorization } : {} }), undefined);

let db: Awaited<ReturnType<typeof startTestDb>>;
let ran = 0;
beforeAll(async () => {
  db = await startTestDb("taskhub_cron_route_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await JobState.deleteMany({});
  ran = 0;
  stepsMock.list = [{ name: "work", run: async () => ++ran }];
  process.env.INLINE_JOBS = "1";
  process.env.CRON_SECRET = SECRET;
});
afterEach(() => {
  for (const k of ["INLINE_JOBS", "CRON_SECRET", "REDIS_URL"]) delete process.env[k];
});

describe("GET /api/cron/jobs", () => {
  it("refuses everyone while CRON_SECRET is unset or empty, also a caller who sends an empty token", async () => {
    for (const unset of [undefined, ""]) {
      if (unset === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = unset;
      for (const header of [undefined, "Bearer ", "Bearer undefined", `Bearer ${SECRET}`]) expect((await call(header)).status, `${unset} ${header}`).toBe(401);
    }
    expect(ran).toBe(0);
    expect(await JobState.countDocuments()).toBe(0);
  });

  it("refuses a missing or wrong token, whatever its length", async () => {
    for (const header of [undefined, SECRET, `Bearer ${SECRET}x`, `Bearer ${SECRET.slice(1)}`, `bearer ${SECRET}`, "Bearer wrong", `Basic ${SECRET}`]) {
      const res = await call(header);
      expect(res.status, header).toBe(401);
      expect(await res.json()).toMatchObject({ code: "UNAUTHORIZED" });
    }
    expect(ran).toBe(0);
  });

  it("runs the work with the right token, and says so when it is not due yet", async () => {
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ status: "ran", done: ["work"], failed: [], notReached: [] });
    const again = await call(`Bearer ${SECRET}`);
    expect(again.status).toBe(200);
    expect(await again.json()).toMatchObject({ status: "not_due", nextRunAt: expect.any(String) });
    expect(ran).toBe(1);
  });

  it("answers 500 when a step failed, with its name but not the reason, and the rest is done", async () => {
    stepsMock.list.unshift({ name: "broken", run: async () => Promise.reject(new Error("mongodb://user:secret@host refused")) });
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ status: "ran", done: ["work"], failed: ["broken"] });
    expect(text).not.toContain("secret@host");
  });

  it("does nothing with REDIS_URL set: the worker process does the work", async () => {
    process.env.REDIS_URL = "redis://redis:6379";
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "disabled" });
    expect(ran).toBe(0);
  });
});

describe("the hosting settings", () => {
  const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");
  const vercel = JSON.parse(read("vercel.json")) as { crons: Array<{ path: string; schedule: string }> };

  it("Vercel Cron calls a route that exists, once a day (the free plan refuses to deploy anything more often)", () => {
    expect(vercel.crons.map((c) => c.path)).toEqual(["/api/cron/jobs"]);
    for (const { schedule } of vercel.crons) expect(schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
  });

  // Next.js reads `maxDuration` from the source and only takes a plain number, so it cannot be imported from the runner.
  it.each(["src/app/layout.tsx", "src/app/api/cron/jobs/route.ts"])("%s may live as long as the runner plans with", (file) => {
    expect(read(file)).toContain(`\nexport const maxDuration = ${JOB_MAX_DURATION_S};\n`);
  });
});
