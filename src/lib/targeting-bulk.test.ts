// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import Task from "@/models/Task";
import User from "@/models/User";
import LedgerTransaction from "@/models/LedgerTransaction";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { reconcile } from "@/lib/ledger/reconcile";
import { MAX_BULK_ROWS, createBulkTasks, csvTemplate, parseCsv, previewBulk } from "@/lib/bulk-tasks";
import { deviceFromUserAgent } from "@/lib/device-type";
import { coinsOf, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/queue/auto-approve-queue", () => ({
  scheduleAutoApprove: vi.fn(async () => true),
  scheduleProofHash: vi.fn(async () => true),
  scheduleDisputeWindow: vi.fn(async () => true),
  cancelDisputeWindow: vi.fn(async () => undefined),
  cancelAutoApprove: vi.fn(async () => undefined),
  scheduleEmbedTask: vi.fn(async () => true),
  scheduleAiTaskPolicy: vi.fn(async () => false),
}));

import { POST as submitPost } from "@/app/api/v1/submissions/route";
import { GET as listGet } from "@/app/api/v1/tasks/route";
import { POST as bulkPost, GET as bulkTemplate } from "@/app/api/v1/tasks/bulk/route";
import { GET as templatesGet, POST as templatesPost } from "@/app/api/v1/task-templates/route";
import { DELETE as templateDelete } from "@/app/api/v1/task-templates/[id]/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_targeting_bulk_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  vi.clearAllMocks();
});

const IN_A_MONTH = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
const MOBILE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36";
const DESKTOP = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36";

function csvOf(n: number, over: (i: number) => Partial<Record<string, string | number>> = () => ({})) {
  const lines = ["title,details,submissionInfo,payableAmount,requiredWorkers,completionDate,category,minLevel,devices"];
  for (let i = 0; i < n; i++) {
    const r = { title: `Rate page number ${i}`, details: "Open the page and tell us honestly what you think.", submissionInfo: "Write three sentences about it.", payableAmount: 5, requiredWorkers: 2, completionDate: IN_A_MONTH, category: "Testing", minLevel: 0, devices: "mobile|desktop", ...over(i) };
    lines.push([r.title, r.details, r.submissionInfo, r.payableAmount, r.requiredWorkers, r.completionDate, r.category, r.minLevel, r.devices].join(","));
  }
  return lines.join("\n");
}

describe("device targeting", () => {
  it("reads phones and desktops from the user agent", () => {
    expect(deviceFromUserAgent(MOBILE)).toBe("mobile");
    expect(deviceFromUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")).toBe("mobile");
    expect(deviceFromUserAgent(DESKTOP)).toBe("desktop");
    expect(deviceFromUserAgent(null)).toBe("desktop");
  });

  async function setup(devices?: Array<"mobile" | "desktop">, minLevel = 0) {
    const buyer = await createUser(1000);
    const worker = await createUser(0);
    await User.updateOne({ _id: worker._id }, { $set: { role: "worker" } });
    const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: { ...taskInput({ requiredWorkers: 3, payableAmount: 5 }), devices, minLevel } });
    if (!res.ok) throw new Error("setup");
    authMock.mockResolvedValue({ user: { id: String(worker._id), role: "worker", name: "W", email: worker.email } });
    return { taskId: String(res.task._id) };
  }
  const submit = (taskId: string, ua: string) =>
    submitPost(new NextRequest("https://app.test/api/v1/submissions", { method: "POST", headers: { "content-type": "application/json", "user-agent": ua }, body: JSON.stringify({ taskId, details: "I did the thing, here is how it went.", proofLinks: ["https://example.com/proof"] }) }), undefined as never);
  const list = async (ua: string) => (await (await listGet(new NextRequest("https://app.test/api/v1/tasks", { headers: { "user-agent": ua } }))).json()).tasks as Array<{ _id: string }>;

  it("a mobile-only task refuses a desktop submission and is hidden from desktop lists, but works on a phone", async () => {
    const { taskId } = await setup(["mobile"]);
    const refused = await submit(taskId, DESKTOP);
    expect(refused.status).toBe(403);
    expect((await refused.json()).code).toBe("DEVICE_NOT_ALLOWED");
    expect((await Task.findById(taskId).lean())?.filledWorkers).toBe(0);
    expect((await list(DESKTOP)).map((t) => String(t._id))).not.toContain(taskId);
    expect((await list(MOBILE)).map((t) => String(t._id))).toContain(taskId);
    expect((await submit(taskId, MOBILE)).status).toBe(201);
  });

  it("a task with no device setting works on both", async () => {
    const { taskId } = await setup(undefined);
    expect((await list(DESKTOP)).map((t) => String(t._id))).toContain(taskId);
    expect((await submit(taskId, DESKTOP)).status).toBe(201);
  });

  it("a task above the worker's level is hidden from their list", async () => {
    const { taskId } = await setup(undefined, 2);
    expect((await list(DESKTOP)).map((t) => String(t._id))).not.toContain(taskId);
  });
});

describe("reading the CSV", () => {
  it("handles quotes, commas, doubled quotes, line breaks inside a field and a byte-order mark", () => {
    const rows = parseCsv('﻿a,b\r\n"x, y","say ""hi"""\n"line\none",2\n');
    expect(rows).toEqual([["a", "b"], ["x, y", 'say "hi"'], ["line\none", "2"]]);
  });
  it("the downloadable template is itself a valid file", async () => {
    const p = previewBulk(csvTemplate());
    expect(p.fileErrors).toEqual([]);
    expect(p.valid).toBe(true);
    expect((await bulkTemplate()).headers.get("content-type")).toContain("text/csv");
  });
  it("reports missing and unknown columns and too many rows", () => {
    expect(previewBulk("title,details\nx,y").fileErrors[0]).toMatch(/Missing columns: submissionInfo/);
    expect(previewBulk(csvOf(1).replace("category", "colour")).fileErrors.join()).toMatch(/Unknown columns: colour/);
    expect(previewBulk(csvOf(MAX_BULK_ROWS + 1)).fileErrors[0]).toMatch(/Too many rows/);
    expect(previewBulk("").fileErrors[0]).toMatch(/empty/);
  });
  it("says what is wrong with the file in codes too, so the page can say it in Bangla", () => {
    expect(previewBulk("").fileProblems).toEqual([{ code: "empty" }]);
    expect(previewBulk("title,details,size\n").fileProblems).toEqual([
      { code: "missingColumns", columns: ["submissionInfo", "payableAmount", "requiredWorkers", "completionDate"] },
      { code: "unknownColumns", columns: ["size"] },
      { code: "noRows" },
    ]);
    expect(previewBulk(csvOf(MAX_BULK_ROWS + 1)).fileProblems).toEqual([{ code: "tooManyRows", rows: MAX_BULK_ROWS + 1 }]);
    expect(previewBulk(csvOf(1)).fileProblems).toEqual([]);
  });
  it("reads numbers and dates typed in Bangla digits, and asks for a number where there is none", () => {
    const p = previewBulk(csvOf(2, (i) => (i === 0 ? { payableAmount: "১২", requiredWorkers: "৩", completionDate: IN_A_MONTH.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]) } : { payableAmount: "ten", requiredWorkers: "" })));
    expect(p.rows[0].task).toMatchObject({ payableAmount: 12, requiredWorkers: 3, completionDate: `${IN_A_MONTH}T17:59:59.999Z` });
    expect(p.rows[1].errors.sort()).toEqual(["payableAmount: Enter the payout in coins", "requiredWorkers: Enter the number of workers"]);
  });
  it("lists the errors of each bad row with its line number", () => {
    const p = previewBulk(csvOf(3, (i) => (i === 1 ? { payableAmount: 0, completionDate: "2001-01-01", devices: "tv" } : {})));
    expect(p.valid).toBe(false);
    expect(p.rows.map((r) => r.ok)).toEqual([true, false, true]);
    expect(p.rows[1].line).toBe(3);
    expect(p.rows[1].errors.join(" ")).toMatch(/payableAmount/);
    expect(p.rows[1].errors.join(" ")).toMatch(/future/);
    expect(p.rows[1].errors.join(" ")).toMatch(/devices/);
  });
});

describe("bulk creation", () => {
  const buyerSession = async (coins: number) => {
    const buyer = await createUser(coins);
    await User.updateOne({ _id: buyer._id }, { $set: { role: "buyer" } });
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer", name: "B", email: buyer.email } });
    return buyer;
  };
  const post = (body: unknown) => bulkPost(new NextRequest("https://app.test/api/v1/tasks/bulk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

  it("a 200-row file posts all 200 tasks with one ledger transaction, and the books still balance", async () => {
    const buyer = await buyerSession(5000); // 200 rows x 5 x 2 = 2000 coins
    const before = await LedgerTransaction.countDocuments({ type: "task_fund" });
    const res = await post({ csv: csvOf(200), mode: "confirm", batchId: "batch-0001" });
    expect(res.status).toBe(201);
    expect((await res.json()).created).toBe(200);
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(200);
    expect(await LedgerTransaction.countDocuments({ type: "task_fund" })).toBe(before + 1);
    expect(await coinsOf(buyer._id)).toBe(3000);
    expect((await reconcile()).ok).toBe(true);
  }, 120_000);

  it("one bad row stops the whole batch: nothing is created and nothing is charged", async () => {
    const buyer = await buyerSession(5000);
    const res = await post({ csv: csvOf(50, (i) => (i === 37 ? { title: "x" } : {})), mode: "confirm", batchId: "batch-0002" });
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.error).toBe("BATCH_INVALID");
    expect(body.preview.rows[37].ok).toBe(false);
    expect(body.preview.rows[37].line).toBe(39);
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(0);
    expect(await coinsOf(buyer._id)).toBe(5000);
  });

  it("a balance that cannot cover the whole file posts nothing", async () => {
    const buyer = await buyerSession(150); // the file costs 200
    const res = await post({ csv: csvOf(20), mode: "confirm", batchId: "batch-0003" });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("INSUFFICIENT_COINS");
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(0);
    expect(await coinsOf(buyer._id)).toBe(150);
    expect((await reconcile()).ok).toBe(true);
  });

  it("repeating a confirmation (a double click) posts once", async () => {
    const buyer = await buyerSession(1000);
    const a = await post({ csv: csvOf(5), mode: "confirm", batchId: "batch-0004" });
    const b = await post({ csv: csvOf(5), mode: "confirm", batchId: "batch-0004" });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect((await b.json()).created).toBe(5);
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(5);
    expect(await coinsOf(buyer._id)).toBe(950);
  });

  it("preview costs nothing and reports the total; only buyers may use it", async () => {
    const buyer = await buyerSession(100);
    const res = await post({ csv: csvOf(4), mode: "preview" });
    const body = await res.json();
    expect(body.valid).toBe(true);
    expect(body.totalCost).toBe(40);
    expect(await Task.countDocuments({ buyerId: buyer._id })).toBe(0);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "worker" } });
    expect((await post({ csv: csvOf(1), mode: "preview" })).status).toBe(401);
  });

  it("the library refuses a file the route would refuse", async () => {
    const buyer = await buyerSession(100);
    const r = await createBulkTasks({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@x.test", csv: "nope", batchId: "x" });
    expect(r.ok).toBe(false);
  });
});

describe("templates", () => {
  const asBuyer = async () => {
    const buyer = await createUser(0);
    authMock.mockResolvedValue({ user: { id: String(buyer._id), role: "buyer", name: "B", email: buyer.email } });
    return buyer;
  };
  const data = { title: "A reusable task title", details: "These are the details of a task that we run each week.", submissionInfo: "Tell us what you found.", payableAmount: 7 };
  const save = (body: unknown) => templatesPost(new NextRequest("https://app.test/api/v1/task-templates", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));

  it("lists the platform templates and the buyer's own, and each platform template is a valid task", async () => {
    await asBuyer();
    const body = await (await templatesGet()).json();
    expect(body.platform.map((t: { name: string }) => t.name)).toEqual(expect.arrayContaining(["App testing feedback", "Short survey", "Data labelling", "Website usability test"]));
    const { taskSchema } = await import("@/lib/validators/task");
    for (const t of body.platform) expect(taskSchema.safeParse({ ...t.data, completionDate: IN_A_MONTH }).success, t.name).toBe(true);
  });

  it("saves, lists and deletes a template, and one buyer cannot see or delete another's", async () => {
    const a = await asBuyer();
    const created = await (await save({ name: "Weekly check", data })).json();
    expect((await (await templatesGet()).json()).own).toHaveLength(1);
    await asBuyer(); // another buyer
    expect((await (await templatesGet()).json()).own).toHaveLength(0);
    const del = await templateDelete(new NextRequest("https://app.test/x", { method: "DELETE" }), { params: Promise.resolve({ id: created.id }) });
    expect(del.status).toBe(404);
    authMock.mockResolvedValue({ user: { id: String(a._id), role: "buyer" } });
    const ok = await templateDelete(new NextRequest("https://app.test/x", { method: "DELETE" }), { params: Promise.resolve({ id: created.id }) });
    expect(ok.status).toBe(200);
  });

  it("refuses a template that is not a valid task", async () => {
    await asBuyer();
    expect((await save({ name: "Bad", data: { title: "x" } })).status).toBe(400);
  });
});
