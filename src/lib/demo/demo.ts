/**
 * Demo accounts and sample data (roadmap 4.5): `npm run demo:seed` and `npm run demo:reset`.
 *
 * Everything the demo creates is tagged by its email address: every demo account
 * ends in `@demo.taskhub.local`, and the reset finds the demo's data by those
 * accounts only. The sample tasks, submissions, payment and coin movements are
 * created through the real ledger flows (`createFundedTask`, `submitWork`,
 * `approveSubmission`, `rejectSubmission`, `creditPayment`), so balances reconcile.
 *
 * Safety: both operations refuse to run unless `DEMO_MODE=1` and the database name
 * contains "demo" (see `assertDemoMode`), so they cannot be pointed at a real
 * database by accident, and the scheduled workflow cannot reset production data.
 */
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import ApiKey from "@/models/ApiKey";
import AuditLog from "@/models/AuditLog";
import DeviceSighting from "@/models/DeviceSighting";
import Dispute from "@/models/Dispute";
import FraudFlag from "@/models/FraudFlag";
import HelpFeedback from "@/models/HelpFeedback";
import IdempotencyKey from "@/models/IdempotencyKey";
import LedgerAccount from "@/models/LedgerAccount";
import LedgerTransaction from "@/models/LedgerTransaction";
import Message from "@/models/Message";
import MfaCredential from "@/models/MfaCredential";
import MfaSession from "@/models/MfaSession";
import Passkey from "@/models/Passkey";
import Notification from "@/models/Notification";
import Outbox from "@/models/Outbox";
import PasswordResetToken from "@/models/PasswordResetToken";
import Payment from "@/models/Payment";
import PaymentEvent from "@/models/PaymentEvent";
import PayoutAccount from "@/models/PayoutAccount";
import PushSubscription from "@/models/PushSubscription";
import RecoEvent from "@/models/RecoEvent";
import Referral from "@/models/Referral";
import Submission from "@/models/Submission";
import SupportTicket from "@/models/SupportTicket";
import Task from "@/models/Task";
import TaskTemplate from "@/models/TaskTemplate";
import TaskView from "@/models/TaskView";
import User from "@/models/User";
import UserBadge from "@/models/UserBadge";
import WebhookDelivery from "@/models/WebhookDelivery";
import WebhookEndpoint from "@/models/WebhookEndpoint";
import Withdrawal from "@/models/Withdrawal";
import WorkerApplication from "@/models/WorkerApplication";
import { deadlineEnd, dhakaDateKey } from "@/lib/dhaka-day";
import { BUYER_INITIAL_COINS, WORKER_INITIAL_COINS } from "@/lib/constants";
import { DEMO_EMAIL_DOMAIN } from "@/lib/demo-accounts";
import { creditPayment } from "@/lib/payments/credit";
import { parseAccount } from "@/lib/ledger/accounts";
import { createUserWithBonus } from "@/lib/ledger/flows/users";
import { createFundedTask } from "@/lib/ledger/flows/tasks";
import { approveSubmission, rejectSubmission, submitWork } from "@/lib/ledger/flows/submissions";

export { DEMO_EMAIL_DOMAIN };
const DEMO_EMAIL_PATTERN = /@demo\.taskhub\.local$/i;
export const DEMO_DB_MARKER = "demo";
export const MIN_DEMO_PASSWORD_LENGTH = 8;

export class DemoGuardError extends Error {}

/** The environment variables the demo reads (`process.env`, or a plain object in tests). */
export type Env = Record<string, string | undefined>;

/** The database name in a MongoDB connection string (empty when there is none). */
export function databaseNameOf(uri: string | undefined): string {
  const match = /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/i.exec(uri ?? "");
  return match ? decodeURIComponent(match[1]) : "";
}

/**
 * Throws unless the demo is explicitly switched on (`DEMO_MODE=1`) and the database it
 * would touch is named like a demo database (its name contains "demo"). Returns the URI.
 */
export function assertDemoMode(env: Env = process.env, dbName?: string): string {
  if (env.DEMO_MODE !== "1") {
    throw new DemoGuardError("Refusing to run: DEMO_MODE is not set to 1. The demo scripts only run against a demo database.");
  }
  const uri = env.MONGODB_URI;
  if (!uri) throw new DemoGuardError("MONGODB_URI is not set.");
  const name = dbName ?? databaseNameOf(uri);
  if (!name.toLowerCase().includes(DEMO_DB_MARKER)) {
    throw new DemoGuardError(
      `Refusing to run: the database name "${name || "(none)"}" does not contain "${DEMO_DB_MARKER}". ` +
        'Use a dedicated demo database, for example ".../taskhub_demo".',
    );
  }
  return uri;
}

export interface DemoPasswords {
  admin: string;
  buyer: string;
  worker: string;
}

/** The three passwords come from the environment; there are no built-in defaults. */
export function demoPasswordsFromEnv(env: Env = process.env): DemoPasswords {
  const names = ["DEMO_ADMIN_PASSWORD", "DEMO_BUYER_PASSWORD", "DEMO_WORKER_PASSWORD"] as const;
  const missing = names.filter((n) => !env[n] || env[n]!.length < MIN_DEMO_PASSWORD_LENGTH);
  if (missing.length) {
    throw new DemoGuardError(`Set ${missing.join(", ")} (at least ${MIN_DEMO_PASSWORD_LENGTH} characters each). See .env.example.`);
  }
  return { admin: env.DEMO_ADMIN_PASSWORD!, buyer: env.DEMO_BUYER_PASSWORD!, worker: env.DEMO_WORKER_PASSWORD! };
}

export const DEMO_ADMIN = { name: "Demo Admin (read-only)", email: `demo-admin@${DEMO_EMAIL_DOMAIN}` };
export const DEMO_BUYER = { name: "Demo Buyer", email: `demo-buyer@${DEMO_EMAIL_DOMAIN}` };
export const DEMO_WORKERS = [
  { name: "Demo Worker", email: `demo-worker@${DEMO_EMAIL_DOMAIN}` },
  { name: "Demo Worker Two", email: `demo-worker2@${DEMO_EMAIL_DOMAIN}` },
  { name: "Demo Worker Three", email: `demo-worker3@${DEMO_EMAIL_DOMAIN}` },
];

/** The coin package the demo buyer "buys" (500 coins). */
const DEMO_TOPUP = { coins: 500, priceUsd: 20 };

const DEMO_TASKS = [
  { title: "Test the signup flow on Android", category: "App Testing", reward: 20, slots: 5, details: "Create an account in the demo app on an Android phone and list any bug or confusing step you find." },
  { title: "Write a 100-word product description", category: "Writing & Reviews", reward: 15, slots: 4, details: "Write a clear, friendly product description for the water bottle described in the brief." },
  { title: "Find the pricing of five competitors", category: "Research", reward: 25, slots: 3, details: "Collect the monthly price of five similar tools and put them in a short list with links." },
  { title: "Transcribe a 2-minute audio clip", category: "Video & Audio", reward: 10, slots: 6, details: "Listen to the clip and type what is said, word for word, with punctuation." },
  { title: "Tag fifty product photos", category: "Data Entry", reward: 12, slots: 4, details: "Add one colour tag and one type tag to each of fifty product photos in the sheet." },
  { title: "Proofread a one-page article", category: "Writing & Reviews", reward: 8, slots: 5, details: "Fix spelling and grammar in the article and send back the corrected text." },
];

type Outcome = "approved" | "pending" | "rejected";
/** [task index, worker index, what the buyer did with it]. Each worker stays under the level-0 daily cap. */
const DEMO_SUBMISSIONS: [number, number, Outcome][] = [
  [0, 0, "approved"], [1, 0, "approved"], [3, 0, "approved"], [4, 0, "pending"], [2, 0, "rejected"],
  [0, 1, "approved"], [1, 1, "pending"], [3, 1, "approved"], [5, 1, "approved"],
  [0, 2, "pending"], [2, 2, "pending"], [3, 2, "pending"], [5, 2, "pending"],
];

export interface SeedSummary {
  usersCreated: number;
  tasksCreated: number;
  submissionsCreated: number;
  skipped: string[];
}

async function ensureUser(
  who: { name: string; email: string },
  role: "worker" | "buyer" | "demo_admin",
  password: string,
  bonus: number,
): Promise<{ id: string; created: boolean }> {
  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await User.findOne({ email: who.email }).select("_id").lean();
  if (existing) {
    // Re-seeding applies the current password from the environment; nothing else changes.
    await User.updateOne({ _id: existing._id }, { $set: { passwordHash, status: "active" } });
    return { id: String(existing._id), created: false };
  }
  const { userId } = await createUserWithBonus({
    data: { name: who.name, email: who.email, role, passwordHash },
    bonus,
  });
  if (role === "worker") await User.updateOne({ _id: userId }, { $set: { workerStatus: "approved" } });
  return { id: userId, created: true };
}

/**
 * Creates the demo accounts and sample data, or tops up whatever is missing. Safe to run
 * again: accounts are found by email, tasks by title, submissions by task and worker.
 * Call `assertDemoMode` first (the scripts do); this function expects an open connection.
 */
export async function seedDemo(passwords: DemoPasswords = demoPasswordsFromEnv()): Promise<SeedSummary> {
  const summary: SeedSummary = { usersCreated: 0, tasksCreated: 0, submissionsCreated: 0, skipped: [] };

  const admin = await ensureUser(DEMO_ADMIN, "demo_admin", passwords.admin, 0);
  const buyer = await ensureUser(DEMO_BUYER, "buyer", passwords.buyer, BUYER_INITIAL_COINS);
  const workers = [];
  for (const w of DEMO_WORKERS) workers.push(await ensureUser(w, "worker", passwords.worker, WORKER_INITIAL_COINS));
  summary.usersCreated = [admin, buyer, ...workers].filter((u) => u.created).length;

  // The buyer's coin purchase goes through the real payment-credit path, once.
  const bought = await Payment.exists({ userId: buyer.id, "meta.demoSeed": "topup" });
  if (!bought) {
    const payment = await Payment.create({
      userId: buyer.id,
      userEmail: DEMO_BUYER.email,
      gateway: "stripe",
      coinsPurchased: DEMO_TOPUP.coins,
      amount: DEMO_TOPUP.priceUsd,
      currency: "usd",
      meta: { demoSeed: "topup" },
    });
    const res = await creditPayment({
      paymentId: String(payment._id),
      expected: { amount: DEMO_TOPUP.priceUsd, currency: "usd" },
      gateway: { name: "stripe", transactionId: `demo-txn-${payment._id}`, meta: { demoSeed: "topup" } },
    });
    if (!res.credited) throw new Error(`Demo top-up was refused: ${res.reason}`);
  }

  const completionDate = deadlineEnd(dhakaDateKey(new Date(Date.now() + 14 * 86_400_000)));
  const taskIds: string[] = [];
  for (const t of DEMO_TASKS) {
    const found = await Task.findOne({ buyerId: buyer.id, title: t.title }).select("_id").lean();
    if (found) {
      taskIds.push(String(found._id));
      continue;
    }
    const res = await createFundedTask({
      buyerId: buyer.id,
      buyerName: DEMO_BUYER.name,
      buyerEmail: DEMO_BUYER.email,
      data: {
        title: t.title,
        details: t.details,
        category: t.category,
        requiredWorkers: t.slots,
        payableAmount: t.reward,
        completionDate,
        submissionInfo: "Send a screenshot or a link as proof, plus a short note about what you did.",
      },
    });
    if (!res.ok) {
      summary.skipped.push(`task "${t.title}": buyer cannot afford it`);
      taskIds.push("");
      continue;
    }
    summary.tasksCreated += 1;
    taskIds.push(String(res.task._id));
  }

  for (const [ti, wi, outcome] of DEMO_SUBMISSIONS) {
    const taskId = taskIds[ti];
    const worker = workers[wi];
    if (!taskId) continue;
    const label = `"${DEMO_TASKS[ti].title}" by ${DEMO_WORKERS[wi].name}`;
    if (await Submission.exists({ taskId, workerId: worker.id })) continue;
    const sub = await submitWork({
      taskId,
      worker: { id: worker.id, name: DEMO_WORKERS[wi].name, email: DEMO_WORKERS[wi].email },
      data: { details: `Demo proof for "${DEMO_TASKS[ti].title}".`, proofLinks: [`https://example.com/demo-proof/${ti}-${wi}`] },
    });
    if (!sub.ok) {
      summary.skipped.push(`submission ${label}: ${sub.reason}`);
      continue;
    }
    summary.submissionsCreated += 1;
    const submissionId = String(sub.submission._id);
    if (outcome === "approved") await approveSubmission({ submissionId, buyerId: buyer.id });
    if (outcome === "rejected") {
      await rejectSubmission({ submissionId, buyerId: buyer.id, reason: "The screenshot does not show the pricing page." });
    }
  }
  return summary;
}

export interface ResetSummary {
  users: number;
  tasks: number;
  submissions: number;
  journalTransactions: number;
  escrowAccounts: number;
}

/** What `resetDemo` refuses to do: the demo's data is tied to an account that is not a demo account. */
export class DemoResetConflictError extends Error {}

/**
 * Deletes ONLY the demo's data: the accounts ending in `@demo.taskhub.local` and
 * everything that belongs to them (tasks, escrow accounts, submissions, payments,
 * withdrawals, messages, notifications, ...). Nothing else is touched.
 *
 * The journal is append-only for the application, so this is the one place that removes
 * rows from it, through the driver and only inside this guarded demo reset: the rows
 * that involve a demo account, with the balances of the `system:*` accounts they moved
 * taken back out in the same transaction, so the ledger still sums to zero. If any
 * journal row or submission ties a demo account to someone who is not a demo account,
 * it stops and changes nothing (`DemoResetConflictError`).
 */
export async function resetDemo(): Promise<ResetSummary> {
  const users = await User.find({ email: DEMO_EMAIL_PATTERN }).select("_id").lean();
  const userIds = users.map((u) => u._id as mongoose.Types.ObjectId);
  const userIdStrings = userIds.map(String);
  const tasks = await Task.find({ buyerId: { $in: userIds } }).select("_id").lean();
  const taskIds = tasks.map((t) => t._id as mongoose.Types.ObjectId);
  const taskIdStrings = taskIds.map(String);

  const demoAccounts = new Set([...userIdStrings.map((id) => `user:${id}`), ...taskIdStrings.map((id) => `escrow:task:${id}`)]);
  const journal = demoAccounts.size
    ? await LedgerTransaction.find({ "entries.accountId": { $in: [...demoAccounts] } }).lean()
    : [];

  for (const tx of journal) {
    for (const e of tx.entries) {
      const kind = parseAccount(e.accountId)?.kind;
      if (kind !== "system" && !demoAccounts.has(e.accountId)) {
        throw new DemoResetConflictError(`Journal transaction ${tx._id} (${tx.type}) involves ${e.accountId}, which is not a demo account. Nothing was deleted.`);
      }
    }
  }
  const foreign = await Submission.countDocuments({ taskId: { $in: taskIds }, workerId: { $nin: userIds } });
  if (foreign > 0) {
    throw new DemoResetConflictError(`${foreign} submission(s) on demo tasks come from accounts that are not demo accounts. Nothing was deleted.`);
  }

  const systemDelta = new Map<string, number>();
  for (const tx of journal) {
    for (const e of tx.entries) {
      if (parseAccount(e.accountId)?.kind === "system") systemDelta.set(e.accountId, (systemDelta.get(e.accountId) ?? 0) + e.amount);
    }
  }

  const db = mongoose.connection;
  const col = (m: { collection: { name: string } }) => db.collection(m.collection.name);
  // Both ObjectId and string forms: some collections store the user id as a string.
  const anyId = [...userIds, ...userIdStrings];
  const summary: ResetSummary = { users: userIds.length, tasks: taskIds.length, submissions: 0, journalTransactions: journal.length, escrowAccounts: taskIds.length };

  await db.transaction(async (session) => {
    const del = async (m: { collection: { name: string } }, filter: Record<string, unknown>) =>
      (await col(m).deleteMany(filter, { session })).deletedCount;
    summary.submissions = await del(Submission, { $or: [{ taskId: { $in: taskIds } }, { workerId: { $in: userIds } }] });
    const payments = await col(Payment).find({ userId: { $in: userIds } }, { session, projection: { _id: 1 } }).toArray();
    await del(PaymentEvent, { paymentId: { $in: payments.map((p) => String(p._id)) } });
    await del(Payment, { userId: { $in: userIds } });
    await del(Withdrawal, { workerId: { $in: userIds } });
    await del(Dispute, { $or: [{ workerId: { $in: userIds } }, { buyerId: { $in: userIds } }] });
    await del(Message, { $or: [{ senderId: { $in: userIds } }, { receiverId: { $in: userIds } }, { taskId: { $in: taskIds } }] });
    await del(Notification, { toUserId: { $in: userIds } });
    await del(Outbox, { $or: [{ "payload.toUserId": { $in: anyId } }, { "payload.toEmail": DEMO_EMAIL_PATTERN }] });
    for (const [model, field] of [
      [ApiKey, "userId"], [DeviceSighting, "userId"], [FraudFlag, "userId"], [HelpFeedback, "userId"],
      [IdempotencyKey, "userId"], [MfaCredential, "userId"], [MfaSession, "userId"], [Passkey, "userId"], [PayoutAccount, "userId"],
      [PushSubscription, "userId"], [RecoEvent, "userId"], [SupportTicket, "userId"], [TaskTemplate, "ownerId"],
      [TaskView, "workerId"], [UserBadge, "userId"], [WebhookEndpoint, "userId"], [WebhookDelivery, "userId"],
      [WorkerApplication, "userId"], [Referral, "referrerId"], [Referral, "referredId"],
    ] as const) {
      await del(model, { [field]: { $in: anyId } });
    }
    await del(PasswordResetToken, { email: DEMO_EMAIL_PATTERN });
    await del(AuditLog, { $or: [{ actorId: { $in: userIdStrings } }, { targetId: { $in: [...userIdStrings, ...taskIdStrings] } }] });

    if (journal.length) await col(LedgerTransaction).deleteMany({ _id: { $in: journal.map((t) => t._id) } }, { session });
    for (const [accountId, delta] of systemDelta) {
      await LedgerAccount.updateOne({ _id: accountId }, { $inc: { balance: -delta } }, { session });
    }
    await LedgerAccount.deleteMany({ _id: { $in: taskIdStrings.map((id) => `escrow:task:${id}`) } }, { session });
    await Task.deleteMany({ _id: { $in: taskIds } }, { session });
    await User.deleteMany({ _id: { $in: userIds } }, { session });
  });
  return summary;
}
