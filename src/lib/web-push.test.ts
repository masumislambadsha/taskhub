// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import { NextRequest } from "next/server";
import PushSubscription from "@/models/PushSubscription";
import User from "@/models/User";
import { createUser, startTestDb } from "@/lib/payments/test-utils";
import manifest from "@/app/manifest";
import { categoryFor, DEFAULT_PREFS, isAllowedPushEndpoint, resolvePrefs, sendPushToUser, type PushSender } from "./web-push";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));

import { POST as subscribePost, DELETE as subscribeDelete } from "@/app/api/v1/push/subscribe/route";
import { GET as configGet } from "@/app/api/v1/push/config/route";
import { GET as settingsGet, PATCH as settingsPatch } from "@/app/api/v1/notification-settings/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_web_push_test");
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await PushSubscription.deleteMany({});
  vi.clearAllMocks();
});
afterEach(() => {
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
});

const EP = "https://fcm.googleapis.com/fcm/send/abc123";
const keys = { p256dh: "B".repeat(30), auth: "A".repeat(20) };
const req = (method: string, body: unknown) => new NextRequest("http://localhost/api/v1/x", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
async function signedIn() {
  const u = await createUser(0);
  authMock.mockResolvedValue({ user: { id: String(u._id), role: "worker" } });
  return String(u._id);
}

describe("preferences", () => {
  it("defaults: chat, approvals and payouts on, promotions off; stored values override", () => {
    expect(DEFAULT_PREFS).toEqual({ chat: true, approvals: true, payouts: true, promotions: false });
    expect(resolvePrefs({ chat: false, promotions: true })).toEqual({ chat: false, approvals: true, payouts: true, promotions: true });
  });
  it("picks a category from the link when none is given", () => {
    expect(categoryFor({ actionRoute: "/worker/messages" })).toBe("chat");
    expect(categoryFor({ actionRoute: "/worker/withdrawals" })).toBe("payouts");
    expect(categoryFor({ actionRoute: "/buyer/submissions" })).toBe("approvals");
    expect(categoryFor({ category: "promotions", actionRoute: "/worker/withdrawals" })).toBe("promotions");
  });
});

describe("endpoint allowlist (no request forgery)", () => {
  it("accepts the browser push services and nothing else", () => {
    for (const ok of [EP, "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) expect(isAllowedPushEndpoint(ok)).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://127.0.0.1/x", "https://localhost/x", "https://169.254.169.254/latest", "https://fcm.googleapis.com.evil.com/x", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com:8443/x", "https://user@fcm.googleapis.com/x", "not a url"]) expect(isAllowedPushEndpoint(bad)).toBe(false);
  });
});

describe("sendPushToUser", () => {
  it("sends to every device, respects the category setting, and deletes subscriptions the service reports gone", async () => {
    const userId = await signedIn();
    await PushSubscription.create([
      { userId, endpoint: EP, keys },
      { userId, endpoint: EP + "gone", keys },
      { userId, endpoint: EP + "flaky", keys },
    ]);
    const sender: PushSender = vi.fn(async (sub) => {
      if (sub.endpoint.endsWith("gone")) throw Object.assign(new Error("gone"), { statusCode: 410 });
      if (sub.endpoint.endsWith("flaky")) throw Object.assign(new Error("busy"), { statusCode: 503 });
    });
    const res = await sendPushToUser(userId, "payouts", { title: "TaskHub", body: "Your withdrawal was paid", url: "/worker/withdrawals" }, sender);
    expect(res).toEqual({ sent: 1, removed: 1 });
    expect(await PushSubscription.countDocuments({ userId })).toBe(2); // only the 410 one is deleted; a 503 is kept

    // promotions are off by default: nothing is sent
    expect(await sendPushToUser(userId, "promotions", { title: "t", body: "b", url: "/" }, sender)).toEqual({ sent: 0, removed: 0 });
    // turning payouts off stops payout pushes
    await User.updateOne({ _id: userId }, { $set: { "notificationPrefs.payouts": false } });
    expect(await sendPushToUser(userId, "payouts", { title: "t", body: "b", url: "/" }, sender)).toEqual({ sent: 0, removed: 0 });
  });

  it("does nothing when VAPID keys are not set, clips the text, and keeps links on this site", async () => {
    const userId = await signedIn();
    await PushSubscription.create({ userId, endpoint: EP, keys });
    expect(await sendPushToUser(userId, "chat", { title: "t", body: "b", url: "/" })).toEqual({ sent: 0, removed: 0 });
    const sender = vi.fn(async () => undefined);
    await sendPushToUser(userId, "chat", { title: "T".repeat(500), body: "B".repeat(500), url: "https://evil.example/x" }, sender as PushSender);
    const sent = JSON.parse((sender.mock.calls[0] as unknown[])[1] as string);
    expect(sent.title).toHaveLength(80);
    expect(sent.body).toHaveLength(200);
    expect(sent.url).toBe("/");
  });
});

describe("routes", () => {
  it("subscribe validates the endpoint, upserts, caps devices, and delete only removes your own", async () => {
    const userId = await signedIn();
    expect((await subscribePost(req("POST", { endpoint: "https://127.0.0.1/x", keys }))).status).toBe(400);
    expect((await subscribePost(req("POST", { endpoint: EP, keys }))).status).toBe(200);
    expect((await subscribePost(req("POST", { endpoint: EP, keys }))).status).toBe(200);
    expect(await PushSubscription.countDocuments({ userId })).toBe(1);
    for (let i = 0; i < 9; i++) await subscribePost(req("POST", { endpoint: `${EP}${i}`, keys }));
    expect((await subscribePost(req("POST", { endpoint: `${EP}extra`, keys }))).status).toBe(400);

    const other = await createUser(0);
    authMock.mockResolvedValue({ user: { id: String(other._id), role: "worker" } });
    await subscribeDelete(req("DELETE", { endpoint: EP }));
    expect(await PushSubscription.countDocuments({ endpoint: EP })).toBe(1); // not theirs
    authMock.mockResolvedValue({ user: { id: userId, role: "worker" } });
    await subscribeDelete(req("DELETE", { endpoint: EP }));
    expect(await PushSubscription.countDocuments({ endpoint: EP })).toBe(0);
  });

  it("everything needs a session, and the demo admin cannot change anything", async () => {
    authMock.mockResolvedValue(null);
    expect((await configGet()).status).toBe(401);
    expect((await subscribePost(req("POST", { endpoint: EP, keys }))).status).toBe(401);
    expect((await settingsGet()).status).toBe(401);
    expect((await settingsPatch(req("PATCH", { chat: false }))).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: "x", role: "demo_admin" } });
    expect((await subscribePost(req("POST", { endpoint: EP, keys }))).status).toBe(403);
    expect((await settingsPatch(req("PATCH", { chat: false }))).status).toBe(403);
  });

  it("settings round-trip and reject unknown keys; config returns the key only when configured", async () => {
    await signedIn();
    expect((await (await configGet()).json()).publicKey).toBeNull();
    process.env.VAPID_PUBLIC_KEY = "pub";
    process.env.VAPID_PRIVATE_KEY = "priv";
    expect((await (await configGet()).json()).publicKey).toBe("pub");
    expect((await (await settingsGet()).json()).prefs).toEqual(DEFAULT_PREFS);
    const res = await settingsPatch(req("PATCH", { promotions: true, chat: false }));
    expect((await res.json()).prefs).toEqual({ chat: false, approvals: true, payouts: true, promotions: true });
    expect((await settingsPatch(req("PATCH", { admin: true }))).status).toBe(400);
  });
});

describe("installability and the service worker", () => {
  it("the manifest is standalone with 192, 512 and a maskable icon, and the files exist", () => {
    const m = manifest();
    expect(m.display).toBe("standalone");
    const icons = m.icons ?? [];
    expect(icons.some((i) => i.sizes === "192x192")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
    for (const i of icons) expect(fs.existsSync(path.join(process.cwd(), "public", i.src))).toBe(true);
  });

  it("the service worker never caches /api or navigations, and only caches build files and icons", () => {
    const sw = fs.readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");
    expect(sw).toMatch(/pathname\.startsWith\("\/api\/"\)\) return/);
    // Only these paths are ever written to the cache.
    expect(sw.match(/startsWith\("\/[^"]+"\)/g)?.sort()).toEqual(['startsWith("/_next/static/")', 'startsWith("/api/")', 'startsWith("/icons/")']);
    expect(sw.match(/c\.put\(/g)).toHaveLength(1);
    // A navigation goes to the network and only falls back to the offline page.
    expect(sw).toMatch(/req\.mode === "navigate"[\s\S]*fetch\(req\)\.catch/);
    expect(sw).toMatch(/startsWith\("\/"\) \? data\.url/);
  });
});
