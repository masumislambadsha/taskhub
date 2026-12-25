import { createHmac } from "node:crypto";
import { Types } from "mongoose";
import { clientIp } from "@/lib/audit";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { deviceIdFromHeaders } from "@/lib/device-cookie";
import { logger } from "@/lib/logger";
import DeviceSighting from "@/models/DeviceSighting";
import FraudFlag from "@/models/FraudFlag";
import Submission from "@/models/Submission";
import User from "@/models/User";

const log = logger.child({ module: "fraud-signals" });

/** The same device on this many accounts is a strong signal. */
export const SHARED_DEVICE_MIN_ACCOUNTS = 3;

/**
 * One inbox, one account: lower case, and for Gmail remove the dots and
 * anything after a "+" in the local part (john.doe+a@gmail.com is john doe's inbox).
 */
export function normalizeEmail(email: string): string {
  const [localRaw, domainRaw] = email.trim().toLowerCase().split("@");
  if (!domainRaw) return email.trim().toLowerCase();
  let local = localRaw;
  let domain = domainRaw;
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.split("+")[0].replace(/\./g, "");
  else local = local.split("+")[0];
  return `${local}@${domain}`;
}

function ipSalt(): string {
  const salt = process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!salt) {
    if (process.env.NODE_ENV === "production") throw new Error("IP_HASH_SECRET (or AUTH_SECRET) is required");
    return "dev-only-ip-salt";
  }
  return salt;
}

export function hashIp(ip: string): string {
  return createHmac("sha256", ipSalt()).update(ip).digest("hex");
}

/**
 * The device ID of a request: the server-issued httpOnly cookie if it is valid, otherwise the
 * `x-device-id` header (clients that keep no cookies). The header never replaces a valid cookie.
 */
export function deviceIdFrom(headers: Headers): string | null {
  return deviceIdFromHeaders(headers);
}

export type SightingContext = "register" | "login" | "submit" | "withdraw";

/** Remembers that this user was seen on this device (and from this IP, hashed). Never throws. */
export async function recordSighting(userId: string, headers: Headers, context: SightingContext): Promise<void> {
  try {
    const deviceId = deviceIdFrom(headers);
    if (!deviceId) return;
    const now = new Date();
    await DeviceSighting.updateOne(
      { userId: new Types.ObjectId(userId), deviceId },
      {
        $set: {
          lastSeen: now,
          ipHash: hashIp(clientIp(headers) ?? "unknown"),
          userAgent: headers.get("user-agent")?.slice(0, 300) || undefined,
          context,
        },
        $setOnInsert: { firstSeen: now },
      },
      { upsert: true },
    );
  } catch (err) {
    log.warn({ err, userId }, "could not record device sighting");
  }
}

type Pair = [Types.ObjectId, Types.ObjectId];

/**
 * One flag per pair of accounts and type, always on the younger of the two. So it does not matter which of them is seen
 * next: the pair is not flagged again, and an admin's answer is final.
 */
async function flagPairs(pairs: Pair[], type: "shared_device" | "self_dealing", accounts: number): Promise<number> {
  if (pairs.length === 0) return 0;
  const res = await FraudFlag.bulkWrite(
    pairs.map(([a, b]) => {
      const [otherUserId, userId] = String(a) < String(b) ? [a, b] : [b, a];
      return {
        updateOne: {
          filter: { userId, type, "evidence.otherUserId": otherUserId, accountLevel: true },
          update: { $setOnInsert: { severity: "high", status: "open", createdAt: new Date(), evidence: { otherUserId, accounts } } },
          upsert: true,
        },
      };
    }),
    { ordered: false },
  );
  return res.upsertedCount;
}

/**
 * Looks at the user's devices and flags accounts that share them.
 *
 * - The same device on 3 or more accounts: high, one flag per pair of them.
 * - A worker and a buyer on the same device where the worker did work for that buyer
 *   (self-dealing): high.
 * - The same IP alone is not a rule (carriers and offices share IPs).
 * - The same payout number on 2 or more accounts is handled where withdrawals are
 *   requested (withdrawal-risk.ts).
 *
 * The shared demo accounts are not counted: every visitor uses them, so sharing a device with one says nothing.
 *
 * Never throws.
 */
export async function evaluateLinks(userId: string): Promise<{ created: number }> {
  try {
    const me = new Types.ObjectId(userId);
    const mine = await DeviceSighting.find({ userId: me }).select("deviceId").lean();
    let created = 0;
    for (const { deviceId } of mine) {
      const sharing = (await DeviceSighting.find({ deviceId }).sort({ firstSeen: 1 }).select("userId").lean()).map((s) => s.userId);
      if (sharing.length < 2) continue;
      const people = new Map((await User.find({ _id: { $in: sharing } }).select("role email").lean()).map((p) => [String(p._id), p]));
      const isDemo = (id: Types.ObjectId) => isSharedDemoEmail(people.get(String(id))?.email);
      if (isDemo(me)) return { created };
      const others = sharing.filter((id) => !id.equals(me) && !isDemo(id));
      if (others.length === 0) continue;
      const accounts = others.length + 1;
      if (accounts >= SHARED_DEVICE_MIN_ACCOUNTS) {
        // The first two were not flagged while they were alone on it, so their pair comes in with the third account.
        created += await flagPairs([...others.map((other): Pair => [me, other]), [others[0], others[1]]], "shared_device", accounts);
      }
      // Self-dealing: a worker's submissions on a task of a buyer who uses the same device.
      for (const other of others) {
        const [a, b] = [people.get(String(me))?.role, people.get(String(other))?.role];
        const workerId = a === "worker" && b === "buyer" ? me : a === "buyer" && b === "worker" ? other : null;
        const buyerId = workerId === me ? other : me;
        if (!workerId) continue;
        const dealt = await Submission.exists({ workerId, taskBuyerId: buyerId });
        if (dealt) created += await flagPairs([[me, other]], "self_dealing", 2);
      }
    }
    if (created) log.info({ userId, created }, "linked accounts flagged");
    return { created };
  } catch (err) {
    log.warn({ err, userId }, "could not evaluate linked accounts");
    return { created: 0 };
  }
}

/**
 * What a sign-up, a sign-in, a submission and a withdrawal do with the device: remember it, then look for linked
 * accounts. Nothing is kept for the shared demo accounts. Otherwise a visitor who tried the demo worker and the demo
 * buyer and then signed up would be the third account on the device, and the demo worker would be flagged for working
 * for itself.
 */
export async function noteDevice(user: { id: string; email?: string | null }, headers: Headers, context: SightingContext): Promise<void> {
  if (isSharedDemoEmail(user.email)) return;
  await recordSighting(user.id, headers, context);
  await evaluateLinks(user.id);
}
