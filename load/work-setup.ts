/**
 * Setup for the "work" load scenario (`load/work.js`): `npm run load:work-setup`.
 *
 * Creates real accounts through the public API (so passwords, the sign-up bonus and the ledger
 * are exercised exactly as in production), approves the workers in the database (the admin
 * screens need two-factor), gives the buyers coins through the ledger (`adminAdjustment`, so
 * `npm run ledger:reconcile` still balances), signs everyone in with the Auth.js credentials
 * flow, has each buyer post tasks, and writes the session cookies and task IDs to a JSON file
 * that k6 reads.
 *
 * Needs the stack running and a local database (same safety rule as the seed scripts).
 *   BASE_URL      a web instance reached directly (for example http://<web1 container IP>:3000), NOT Nginx:
 *                 behind Nginx every request has the same client IP, and the login limit is 30 per IP per 15 minutes
 *   MONGODB_URI   the same database the stack uses (published port, directConnection)
 *   WORK_WORKERS  default 100   WORK_BUYERS default 10   WORK_TASKS_PER_BUYER default 3
 *   WORK_OUT      default load/.work-sessions.json (git-ignored)
 * Every simulated person gets their own IP through X-Real-IP, so the per-IP login and
 * sign-up limits stay switched on and are not shared.
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import mongoose, { Types } from "mongoose";
import { adjustUserCoins } from "@/lib/ledger/flows/users";

for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // missing: fine
  }
}

const BASE = process.env.BASE_URL || "http://localhost:3000";
const uri = process.env.MONGODB_URI;
if (!uri) throw new Error("MONGODB_URI is not set.");
if (!/^mongodb:\/\/(?:[^/?]*@)?(localhost|127\.0\.0\.1|mongo)[:/?,]/i.test(uri) && process.env.SEED_ALLOW_REMOTE !== "1") {
  throw new Error("Refusing to run against a non-local database. Set SEED_ALLOW_REMOTE=1 to override.");
}
const WORKERS = Number(process.env.WORK_WORKERS || 100);
const BUYERS = Number(process.env.WORK_BUYERS || 10);
const TASKS_PER_BUYER = Number(process.env.WORK_TASKS_PER_BUYER || 3);
const OUT = process.env.WORK_OUT || "load/.work-sessions.json";
const PASSWORD = "Load-pass-1234";
const RUN = randomBytes(3).toString("hex");

const fakeIp = () => `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${1 + (randomBytes(1)[0] % 250)}`;

interface Person {
  email: string;
  role: "worker" | "buyer";
  ip: string;
  cookie?: string;
  id?: string;
}

async function register(p: Person, i: number): Promise<void> {
  const res = await fetch(`${BASE}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": p.ip, "x-device-id": `load-${RUN}-${p.role}-${i}` },
    body: JSON.stringify({ name: `Load ${p.role} ${i}`, email: p.email, password: PASSWORD, confirmPassword: PASSWORD, role: p.role }),
  });
  if (res.status !== 201) throw new Error(`register ${p.email}: ${res.status} ${await res.text()}`);
}

/** Auth.js credentials sign-in over HTTP; returns the session cookie as "name=value". */
async function signIn(p: Person): Promise<string> {
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`, { headers: { "x-real-ip": p.ip } });
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const csrfCookie = (csrfRes.headers.getSetCookie() ?? []).map((c) => c.split(";")[0]).join("; ");
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: csrfCookie, "x-real-ip": p.ip },
    body: new URLSearchParams({ csrfToken, email: p.email, password: PASSWORD, json: "true" }),
  });
  const session = (res.headers.getSetCookie() ?? []).map((c) => c.split(";")[0]).find((c) => /session-token=/.test(c));
  if (!session) throw new Error(`sign-in ${p.email}: ${res.status}, no session cookie (${res.headers.get("location")})`);
  return session;
}

async function pool<T>(items: T[], size: number, fn: (item: T, i: number) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}

async function main() {
  const workers: Person[] = Array.from({ length: WORKERS }, (_, i) => ({ email: `w${i}-${RUN}@work.load.test`, role: "worker", ip: fakeIp() }));
  const buyers: Person[] = Array.from({ length: BUYERS }, (_, i) => ({ email: `b${i}-${RUN}@work.load.test`, role: "buyer", ip: fakeIp() }));
  const everyone = [...buyers, ...workers];

  console.log(`Registering ${everyone.length} accounts through ${BASE} ...`);
  await pool(everyone, 4, (p, i) => register(p, i));

  await mongoose.connect(uri!);
  const users = mongoose.connection.db!.collection("users");
  await users.updateMany({ email: { $in: workers.map((w) => w.email) } }, { $set: { workerStatus: "approved" } });
  const adminId = new Types.ObjectId().toString();
  for (const b of buyers) {
    const u = await users.findOne({ email: b.email });
    const r = await adjustUserCoins({ userId: String(u!._id), delta: 5000, adminId, requestId: `load-${RUN}-${b.email}`, reason: "load test funding" });
    if (!r.ok) throw new Error(`credit ${b.email}: ${r.reason}`);
  }
  await mongoose.disconnect();

  console.log("Signing in ...");
  await pool(everyone, 4, async (p) => {
    p.cookie = await signIn(p);
    const me = await fetch(`${BASE}/api/auth/session`, { headers: { cookie: p.cookie, "x-real-ip": p.ip } });
    p.id = ((await me.json()) as { user?: { id?: string } }).user?.id;
    if (!p.id) throw new Error(`no user id for ${p.email}`);
  });

  console.log("Posting tasks ...");
  const taskIds: string[] = [];
  const taskBuyer: Record<string, number> = {};
  await pool(buyers, 4, async (b, bi) => {
    for (let t = 0; t < TASKS_PER_BUYER; t++) {
      const res = await fetch(`${BASE}/api/v1/tasks`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: b.cookie!, "x-real-ip": b.ip, "idempotency-key": `load-${RUN}-task-${bi}-${t}` },
        body: JSON.stringify({
          title: `Load work task ${RUN}-${bi}-${t}`,
          details: "Load test task: open the link and send proof.",
          category: "Testing",
          requiredWorkers: Math.max(WORKERS, 100),
          payableAmount: 10,
          completionDate: new Date(Date.now() + 7 * 86400000).toISOString(),
          submissionInfo: "A link as proof.",
        }),
      });
      if (res.status !== 201) throw new Error(`task: ${res.status} ${await res.text()}`);
      const id = ((await res.json()) as { _id: string })._id;
      taskIds.push(id);
      taskBuyer[id] = bi;
    }
  });

  writeFileSync(
    OUT,
    JSON.stringify({
      run: RUN,
      base: BASE,
      taskIds,
      taskBuyer, // task ID -> index into "buyers" (the task's owner)
      workers: workers.map((w) => ({ id: w.id, cookie: w.cookie, ip: w.ip })),
      buyers: buyers.map((b) => ({ id: b.id, cookie: b.cookie, ip: b.ip })),
    }),
  );
  console.log(`Wrote ${OUT}: ${workers.length} workers, ${buyers.length} buyers, ${taskIds.length} tasks.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
