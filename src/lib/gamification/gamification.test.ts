// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import mongoose from "mongoose";
import Dispute from "@/models/Dispute";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import User from "@/models/User";
import UserBadge from "@/models/UserBadge";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { createPendingSubmission, createUser, startTestDb, taskInput } from "@/lib/payments/test-utils";
import { dhakaDateKey, dhakaWeekKey, dhakaWeekStart } from "@/lib/earning-limits";
import { BADGES, badgesOf, earnedBadgeIds, evaluateBadges, refreshGamification, type BadgeContext } from "./badges";
import { computeWeeklyLeaderboard, resetLeaderboardCache } from "./leaderboard";
import { computeStreak, recomputeStreak } from "./streak";

const authMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ connectDB: async () => mongoose }));
vi.mock("@/lib/auth", () => ({ auth: authMock }));
import { GET as weeklyGet } from "@/app/api/v1/leaderboard/weekly/route";
import { GET as badgesGet } from "@/app/api/v1/user/badges/route";

let db: Awaited<ReturnType<typeof startTestDb>>;
beforeAll(async () => {
  db = await startTestDb("taskhub_gamification_test");
  await UserBadge.init();
}, 180_000);
afterAll(async () => {
  await db?.stop();
});
beforeEach(async () => {
  await db.reset();
  await Promise.all([UserBadge.deleteMany({}), FraudFlag.deleteMany({}), Dispute.deleteMany({})]);
  resetLeaderboardCache();
});

describe("Dhaka dates and weeks", () => {
  it("the Dhaka date changes at 18:00 UTC", () => {
    expect(dhakaDateKey(new Date("2026-12-02T17:59:59Z"))).toBe("2026-12-02");
    expect(dhakaDateKey(new Date("2026-12-02T18:00:00Z"))).toBe("2026-12-03");
  });

  it("a week starts on Monday 00:00 Dhaka (Sunday 18:00 UTC) and has an ISO week name", () => {
    // 2026-12-02 is a Wednesday; its Dhaka week began Monday 2026-11-30 00:00 Dhaka = Sunday 2026-11-29 18:00 UTC.
    expect(dhakaWeekStart(new Date("2026-12-02T10:00:00Z")).toISOString()).toBe("2026-11-29T18:00:00.000Z");
    expect(dhakaWeekStart(new Date("2026-11-29T17:59:59Z")).toISOString()).toBe("2026-11-22T18:00:00.000Z"); // still Sunday in Dhaka
    expect(dhakaWeekStart(new Date("2026-11-29T18:00:00Z")).toISOString()).toBe("2026-11-29T18:00:00.000Z"); // Monday has begun
    expect(dhakaWeekKey(new Date("2026-12-02T10:00:00Z"))).toBe("2026-W49");
    expect(dhakaWeekKey(new Date("2026-01-01T10:00:00Z"))).toBe("2026-W01");
    expect(dhakaWeekKey(new Date("2025-12-31T10:00:00Z"))).toBe("2026-W01"); // ISO: that week belongs to 2026
    expect(dhakaWeekKey(new Date("2027-01-01T10:00:00Z"))).toBe("2026-W53");
  });
});

describe("streaks", () => {
  it("counts consecutive days, keeps a streak alive until a whole day is missed, and tracks the longest", () => {
    expect(computeStreak([], "2026-12-05")).toEqual({ current: 0, longest: 0, lastActiveDate: null });
    const run = ["2026-12-01", "2026-12-02", "2026-12-03"];
    expect(computeStreak(run, "2026-12-03")).toMatchObject({ current: 3, longest: 3 }); // active today
    expect(computeStreak(run, "2026-12-04")).toMatchObject({ current: 3, longest: 3 }); // today not yet: still alive
    expect(computeStreak(run, "2026-12-05")).toMatchObject({ current: 0, longest: 3 }); // a day was missed
    const gap = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-12-04", "2026-12-05"];
    expect(computeStreak(gap, "2026-12-05")).toEqual({ current: 2, longest: 4, lastActiveDate: "2026-12-05" });
  });

  it("several approvals on one day count as one day, and month and year boundaries work", () => {
    expect(computeStreak(["2026-12-31", "2026-12-31", "2027-01-01", "2027-01-02"], "2027-01-02")).toMatchObject({ current: 3, longest: 3 });
    expect(computeStreak(["2028-02-28", "2028-02-29", "2028-03-01"], "2028-03-01").current).toBe(3); // leap day
  });
});

async function setup() {
  const buyer = await createUser(1_000_000);
  const make = async (reward = 10) => {
    const res = await createFundedTask({ buyerId: String(buyer._id), buyerName: "B", buyerEmail: "b@x.test", data: taskInput({ requiredWorkers: 50, payableAmount: reward }) });
    if (!res.ok) throw new Error("setup failed");
    return res.task;
  };
  return { buyer, make };
}
async function worker(level = 1, name = "W") {
  const w = await createUser(0);
  await User.updateOne({ _id: w._id }, { $set: { role: "worker", name, trust: { score: 50, level, components: {}, capped: false, computedAt: new Date() } } });
  return w;
}
async function approve(task: { _id: mongoose.Types.ObjectId; buyerId: mongoose.Types.ObjectId }, workerId: mongoose.Types.ObjectId, at: Date) {
  const s = await createPendingSubmission(task, workerId);
  await Submission.updateOne({ _id: s._id }, { $set: { status: "approved", decidedAt: at, createdAt: at } });
  return s;
}
const WED = new Date("2026-12-02T10:00:00Z");

describe("weekly leaderboard", () => {
  it("ranks coins earned this week, ties broken stably, and ignores last week", async () => {
    const { make } = await setup();
    const task = await make(10);
    const [a, b, c] = [await worker(1, "Ann"), await worker(1, "Bob"), await worker(1, "Cy")];
    for (let i = 0; i < 3; i++) await approve(task, a._id, WED);
    for (let i = 0; i < 5; i++) await approve(task, b._id, WED);
    await approve(task, c._id, new Date("2026-11-28T10:00:00Z")); // last week
    const board = await computeWeeklyLeaderboard(WED);
    expect(board.weekKey).toBe("2026-W49");
    expect(board.entries.map((e) => [e.rank, e.name, e.coins])).toEqual([[1, "Bob", 50], [2, "Ann", 30]]);
  });

  it("leaves out new (level 0) workers, suspended workers and workers with an open or confirmed fraud flag, and counts nothing from linked buyers", async () => {
    const { make, buyer } = await setup();
    const task = await make(10);
    const other = await createUser(1_000_000);
    const otherTask = await (async () => {
      const res = await createFundedTask({ buyerId: String(other._id), buyerName: "O", buyerEmail: "o@x.test", data: taskInput({ requiredWorkers: 50, payableAmount: 10 }) });
      if (!res.ok) throw new Error("setup failed");
      return res.task;
    })();
    const [good, newbie, suspended, flagged, dismissed, linked] = [await worker(1, "Good"), await worker(0, "Newbie"), await worker(1, "Suspended"), await worker(1, "Flagged"), await worker(1, "Dismissed"), await worker(1, "Linked")];
    await User.updateOne({ _id: suspended._id }, { $set: { status: "suspended" } });
    for (const w of [good, newbie, suspended, flagged, dismissed, linked]) await approve(task, w._id, WED);
    await FraudFlag.create({ userId: flagged._id, submissionId: new mongoose.Types.ObjectId(), type: "duplicate_proof", severity: "high", status: "open", evidence: { otherSubmissionId: new mongoose.Types.ObjectId() } });
    await FraudFlag.create({ userId: dismissed._id, submissionId: new mongoose.Types.ObjectId(), type: "duplicate_proof", severity: "high", status: "dismissed", evidence: { otherSubmissionId: new mongoose.Types.ObjectId() } });
    // "Linked" worked for two buyers; the one linked by a self-dealing flag does not count, the other does.
    // The flag sits on the buyer's side (the buyer was the account being checked): the pair is still linked.
    await FraudFlag.create({ userId: buyer._id, type: "self_dealing", accountLevel: true, severity: "high", status: "confirmed", evidence: { otherUserId: linked._id, accounts: 2 } });
    await approve(otherTask, linked._id, WED);
    await approve(otherTask, linked._id, WED);
    const board = await computeWeeklyLeaderboard(WED);
    expect(board.entries.map((e) => [e.name, e.coins]).sort()).toEqual([["Dismissed", 10], ["Good", 10], ["Linked", 20]].sort());
  });

  it("an empty week is an empty board", async () => {
    expect((await computeWeeklyLeaderboard(WED)).entries).toEqual([]);
  });
});

describe("badges", () => {
  const base: BadgeContext = { approvedTotal: 0, approved90: 0, longestStreak: 0, disputesOpened90: 0, confirmedFlags: 0, weeklyRank: null };
  const ids = (c: Partial<BadgeContext>) => earnedBadgeIds({ ...base, ...c });

  it("each rule has a clear threshold", () => {
    expect(ids({})).toEqual([]);
    expect(ids({ approvedTotal: 1 })).toEqual(["first_task"]);
    expect(ids({ approvedTotal: 99 })).toEqual(["first_task"]);
    expect(ids({ approvedTotal: 100 })).toEqual(["first_task", "approved_100"]);
    expect(ids({ longestStreak: 29 })).toEqual([]);
    expect(ids({ longestStreak: 30 })).toEqual(["streak_30"]);
    expect(ids({ approved90: 9 })).toEqual([]);
    expect(ids({ approved90: 10 })).toEqual(["zero_disputes_90"]);
    expect(ids({ approved90: 10, disputesOpened90: 1 })).toEqual([]);
    expect(ids({ weeklyRank: 10 })).toEqual(["top10_week"]);
    expect(ids({ weeklyRank: 11 })).toEqual([]);
    expect(BADGES.map((b) => b.id)).toEqual(["first_task", "approved_100", "streak_30", "zero_disputes_90", "top10_week"]);
  });

  it("a confirmed fraud flag earns nothing", () => {
    expect(ids({ approvedTotal: 500, longestStreak: 40, approved90: 50, weeklyRank: 1, confirmedFlags: 1 })).toEqual([]);
  });

  it("awards from real data once, however many times it is evaluated", async () => {
    const { make } = await setup();
    const task = await make(10);
    const w = await worker(1, "Earner");
    for (let d = 0; d < 3; d++) await approve(task, w._id, new Date(WED.getTime() - d * 86_400_000));
    const first = await evaluateBadges(String(w._id), WED);
    expect(first?.awarded.sort()).toEqual(["first_task", "top10_week"]);
    expect((await evaluateBadges(String(w._id), WED))?.awarded).toEqual([]); // nothing new
    expect(await UserBadge.countDocuments({ userId: w._id })).toBe(2);
    expect((await badgesOf(String(w._id))).filter((b) => b.earned).map((b) => b.id).sort()).toEqual(["first_task", "top10_week"]);
    expect((await User.findById(w._id).lean())?.streak).toMatchObject({ current: 3, longest: 3 });
  });

  it("approvals from a linked buyer do not count towards badges, and an appeal blocks the zero-disputes badge", async () => {
    const { make, buyer } = await setup();
    const task = await make(10);
    const w = await worker(1, "Ring");
    for (let i = 0; i < 12; i++) await approve(task, w._id, WED);
    await FraudFlag.create({ userId: w._id, type: "self_dealing", accountLevel: true, severity: "high", status: "open", evidence: { otherUserId: buyer._id, accounts: 2 } });
    const res = await evaluateBadges(String(w._id), WED);
    expect(res?.ctx.approvedTotal).toBe(0);
    expect(res?.awarded).toEqual([]);

    // The same when the flag is on the buyer's side.
    const w2 = await worker(1, "Ring2");
    for (let i = 0; i < 3; i++) await approve(task, w2._id, WED);
    await FraudFlag.create({ userId: buyer._id, type: "self_dealing", accountLevel: true, severity: "high", status: "open", evidence: { otherUserId: w2._id, accounts: 2 } });
    expect((await evaluateBadges(String(w2._id), WED))?.ctx.approvedTotal).toBe(0);

    const honest = await worker(1, "Honest");
    const t2 = await make(5);
    for (let i = 0; i < 10; i++) await approve(t2, honest._id, WED);
    await Dispute.create({ submissionId: new mongoose.Types.ObjectId(), taskId: t2._id, workerId: honest._id, buyerId: buyer._id, status: "open", workerStatement: "x".repeat(40) });
    expect((await evaluateBadges(String(honest._id), WED))?.awarded).not.toContain("zero_disputes_90");
  });

  it("the sweep re-evaluates workers with a recent approval", async () => {
    const { make } = await setup();
    const task = await make(10);
    const w = await worker(1, "Recent");
    await approve(task, w._id, new Date());
    expect(await refreshGamification(10)).toBe(1);
    expect(await UserBadge.countDocuments({ userId: w._id, badge: "first_task" })).toBe(1);
    expect((await recomputeStreak(String(w._id))).current).toBe(1);
  });
});

describe("routes", () => {
  it("the weekly board is public, shows only rank, name and coins, and tells a worker their own rank", async () => {
    const { make } = await setup();
    const task = await make(10);
    const [a, b] = [await worker(1, "Ann"), await worker(1, "Bob")];
    await approve(task, a._id, new Date());
    await approve(task, a._id, new Date());
    await approve(task, b._id, new Date());
    authMock.mockResolvedValue(null);
    const anon = await (await weeklyGet()).json();
    expect(anon.top).toEqual([{ rank: 1, name: "Ann", coins: 20 }, { rank: 2, name: "Bob", coins: 10 }]);
    expect(anon).not.toHaveProperty("you");
    expect(JSON.stringify(anon)).not.toMatch(/email|userId|_id/);
    resetLeaderboardCache();
    authMock.mockResolvedValue({ user: { id: String(b._id), role: "worker" } });
    expect((await (await weeklyGet()).json()).you).toEqual({ rank: 2, coins: 10 });
    resetLeaderboardCache();
    const newbie = await worker(0, "New");
    authMock.mockResolvedValue({ user: { id: String(newbie._id), role: "worker" } });
    expect((await (await weeklyGet()).json()).you).toBeNull();
  });

  it("the badges route is for workers and returns every badge with its state", async () => {
    authMock.mockResolvedValue({ user: { id: "x", role: "buyer" } });
    expect((await badgesGet()).status).toBe(401);
    const { make } = await setup();
    const task = await make(10);
    const w = await worker(1, "Earner");
    await approve(task, w._id, new Date());
    authMock.mockResolvedValue({ user: { id: String(w._id), role: "worker" } });
    const body = await (await badgesGet()).json();
    expect(body.badges).toHaveLength(5);
    expect(body.badges.find((b: { id: string }) => b.id === "first_task").earned).toBe(true);
    expect(body.badges.find((b: { id: string }) => b.id === "approved_100").earned).toBe(false);
    expect(body.newlyEarned).toContain("first_task");
  });
});
