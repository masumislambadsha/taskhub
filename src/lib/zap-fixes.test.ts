// @vitest-environment node
// Fixes for what the OWASP ZAP scans and Lighthouse found (docs/zap-scan.md, docs/lighthouse.md).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";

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

import { GET as listGet } from "@/app/api/v1/tasks/route";
import { POST as localePost } from "@/app/api/v1/locale/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_zap_fixes_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  authMock.mockResolvedValue(null);
});

describe("task search", () => {
  it("treats the search text as plain text: regex characters no longer cause a 500 and match literally", async () => {
    const buyer = await createUser(1000);
    for (const title of ["Fix (urgent) [bug] now", "Fix urgent bug now"]) {
      const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: { ...taskInput({ requiredWorkers: 1, payableAmount: 5 }), title } });
      if (!res.ok) throw new Error("setup");
    }
    const search = async (q: string) => {
      const res = await listGet(new NextRequest(`https://app.test/api/v1/tasks?search=${encodeURIComponent(q)}`));
      return { status: res.status, tasks: ((await res.json()).tasks ?? []) as Array<{ title: string }> };
    };
    // The exact string ZAP sent (`'(`) used to be an invalid pattern and answered 500.
    expect((await search("'(")).status).toBe(200);
    expect((await search("(urgent) [bug]")).tasks.map((t) => t.title)).toEqual(["Fix (urgent) [bug] now"]);
    // `.*` is text now, not "anything".
    expect((await search("Fix.*now")).tasks).toHaveLength(0);
    expect((await search("fix urgent")).tasks.map((t) => t.title)).toEqual(["Fix urgent bug now"]);
    // A NUL byte in the text (ZAP sent `%00`) is not valid in a MongoDB regular expression and used to answer 500.
    expect((await search("\u0000")).status).toBe(200);
  });

  it("falls back to the defaults for page, limit and minPayout that are not numbers", async () => {
    const res = await listGet(new NextRequest("https://app.test/api/v1/tasks?page=page&limit=limit&minPayout=minPayout&category=category&buyerOnly=buyerOnly"));
    expect(res.status).toBe(200);
  });

  it("answers 200 for a sort value that is not a known field (the ZAP value `sort AND 1=1 --` made it 500), and still sorts on known ones", async () => {
    const buyer = await createUser(1000);
    for (const [title, payableAmount] of [["Cheap", 2], ["Pricey", 9]] as const) {
      const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@example.test", data: { ...taskInput({ requiredWorkers: 1, payableAmount }), title } });
      if (!res.ok) throw new Error("setup");
    }
    const sorted = async (q: string) => {
      const res = await listGet(new NextRequest(`https://app.test/api/v1/tasks?sort=${encodeURIComponent(q)}`));
      return { status: res.status, titles: ((await res.json()).tasks ?? []).map((t: { title: string }) => t.title) };
    };
    expect((await sorted("sort AND 1=1 -- ")).status).toBe(200);
    expect((await sorted("$where")).status).toBe(200);
    expect((await sorted("-payableAmount")).titles).toEqual(["Pricey", "Cheap"]);
    expect((await sorted("payableAmount")).titles).toEqual(["Cheap", "Pricey"]);
  });
});

describe("language cookie", () => {
  it("is HttpOnly (only the server reads it) and SameSite=Lax", async () => {
    const res = await localePost(new NextRequest("https://app.test/api/v1/locale", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ locale: "bn" }) }));
    expect(res.status).toBe(200);
    const header = res.headers.get("set-cookie") ?? "";
    expect(header).toContain("NEXT_LOCALE=bn");
    expect(header).toMatch(/httponly/i);
    expect(header).toMatch(/samesite=lax/i);
  });
});

describe("configuration found by the scans", () => {
  const read = (p: string) => fs.readFileSync(p, "utf8");
  it("does not send the X-Powered-By header", () => {
    expect(read("next.config.ts")).toMatch(/poweredByHeader:\s*false/);
  });
  it("sign-in, sign-up, password and support forms never fall back to GET (a password would land in the URL)", () => {
    for (const f of ["src/app/(auth)/login/page.tsx", "src/app/(auth)/register/page.tsx", "src/app/(auth)/forgot-password/page.tsx", "src/app/(auth)/reset-password/page.tsx", "src/app/(public)/support/page.tsx", "src/app/(public)/contact/page.tsx", "src/app/(worker)/worker/settings/page.tsx"]) {
      expect(read(f), f).toMatch(/<form\s+method="post"/);
    }
  });
  it("the auth layout has a main landmark and the footer has no unnamed links", () => {
    expect(read("src/app/(auth)/layout.tsx")).toContain("<main");
    expect(read("src/components/layout/Footer.tsx")).not.toContain('href="#"');
  });
});
