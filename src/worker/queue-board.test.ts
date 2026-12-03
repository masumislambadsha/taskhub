// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import type { Queue } from "bullmq";
import { createQueueBoardApp, startQueueBoard } from "./queue-board";

// A queue stand-in: the board only reads counts when a page is requested, which these tests do not do.
const fakeQueue = { name: "auto-approve", metaValues: { version: "bullmq:6" }, getJobCounts: async () => ({}), getJobs: async () => [] } as unknown as Queue;

let server: Server;
let base: string;
beforeAll(async () => {
  server = createQueueBoardApp([fakeQueue], "ops", "s3cret").listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());

const basic = (u: string, p: string) => ({ Authorization: `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}` });

describe("queue board", () => {
  it("asks for a password", async () => {
    const res = await fetch(`${base}/admin/queues/`);
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("Basic");
  });
  it("refuses a wrong user or password", async () => {
    expect((await fetch(`${base}/admin/queues/`, { headers: basic("ops", "nope") })).status).toBe(401);
    expect((await fetch(`${base}/admin/queues/`, { headers: basic("root", "s3cret") })).status).toBe(401);
  });
  it("serves the board to the right login", async () => {
    const res = await fetch(`${base}/admin/queues/`, { headers: basic("ops", "s3cret") });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<html");
  });
  it("serves nothing outside its path", async () => {
    expect((await fetch(`${base}/`, { headers: basic("ops", "s3cret") })).status).toBe(404);
  });
  it("stays off without a password", () => {
    expect(startQueueBoard([fakeQueue], {} as NodeJS.ProcessEnv)).toBeNull();
  });
});
