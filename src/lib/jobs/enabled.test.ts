// @vitest-environment node
import { describe, expect, it } from "vitest";
import { inlineJobsEnabled } from "./enabled";

const on = (env: Record<string, string | undefined>) => inlineJobsEnabled(env);

describe("whether the web app does the background work itself", () => {
  it("never with REDIS_URL set, whatever else is set: the worker process does it", () => {
    expect(on({ REDIS_URL: "redis://redis:6379", NODE_ENV: "production" })).toBe(false);
    expect(on({ REDIS_URL: "redis://redis:6379", NODE_ENV: "production", INLINE_JOBS: "1", VERCEL_ENV: "production" })).toBe(false);
  });

  it("in production without Redis: a plain server and Vercel's production deployment", () => {
    expect(on({ NODE_ENV: "production" })).toBe(true);
    expect(on({ NODE_ENV: "production", REDIS_URL: "" })).toBe(true);
    expect(on({ NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production" })).toBe(true);
  });

  // A preview is built for every pushed branch and is opened for a screenshot. It may share the production database.
  it("not on a Vercel preview, nor on a serverless host that does not say what it is", () => {
    expect(on({ NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview" })).toBe(false);
    expect(on({ NODE_ENV: "production", VERCEL_ENV: "preview" })).toBe(false);
    expect(on({ NODE_ENV: "production", VERCEL: "1" })).toBe(false);
    expect(on({ NODE_ENV: "production", LAMBDA_TASK_ROOT: "/var/task" })).toBe(false);
  });

  it("not in development or tests", () => {
    expect(on({ NODE_ENV: "development" })).toBe(false);
    expect(on({ NODE_ENV: "test" })).toBe(false);
    expect(on({})).toBe(false);
  });

  it("INLINE_JOBS overrides the default both ways, and an empty value means not set", () => {
    for (const off of ["0", "false", "off", " OFF "]) expect(on({ NODE_ENV: "production", INLINE_JOBS: off }), off).toBe(false);
    for (const yes of ["1", "true", "on"]) {
      expect(on({ NODE_ENV: "development", INLINE_JOBS: yes }), yes).toBe(true);
      expect(on({ NODE_ENV: "production", VERCEL_ENV: "preview", INLINE_JOBS: yes }), yes).toBe(true);
    }
    expect(on({ NODE_ENV: "production", INLINE_JOBS: "" })).toBe(true);
    expect(on({ NODE_ENV: "development", INLINE_JOBS: "" })).toBe(false);
  });
});
