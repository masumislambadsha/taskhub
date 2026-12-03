import { sendNotification } from "web-push";
import { z } from "zod";
import { logger } from "@/lib/logger";
import PushSubscription from "@/models/PushSubscription";
import User from "@/models/User";

const log = logger.child({ module: "web-push" });

export const PUSH_CATEGORIES = ["chat", "approvals", "payouts", "promotions"] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];

/** Chat, approvals and payouts are on until the user turns them off; promotions are off until the user turns them on. */
export const DEFAULT_PREFS: Record<PushCategory, boolean> = { chat: true, approvals: true, payouts: true, promotions: false };

export function resolvePrefs(stored?: Partial<Record<PushCategory, boolean | null>> | null): Record<PushCategory, boolean> {
  const out = { ...DEFAULT_PREFS };
  for (const c of PUSH_CATEGORIES) if (typeof stored?.[c] === "boolean") out[c] = stored[c] as boolean;
  return out;
}

/** The setting that applies to a notification: the explicit category, else a guess from where it links to. */
export function categoryFor(n: { category?: PushCategory; actionRoute?: string }): PushCategory {
  if (n.category) return n.category;
  const route = n.actionRoute ?? "";
  if (/messages|chat/.test(route)) return "chat";
  if (/withdraw|earnings|payments|coins|wallet/.test(route)) return "payouts";
  return "approvals";
}

export const MAX_DEVICES_PER_USER = 10;

/**
 * The server posts to whatever endpoint a subscription names, so only the real
 * browser push services are accepted. Anything else (an internal address, an
 * attacker's server) would turn this feature into a request-forgery tool.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/, /^updates-autopush\.(stage\.)?mozaws\.net$/];
export function isAllowedPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && PUSH_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

export const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isAllowedPushEndpoint, "Not a known push service"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});

export const prefsSchema = z.object({ chat: z.boolean().optional(), approvals: z.boolean().optional(), payouts: z.boolean().optional(), promotions: z.boolean().optional() }).strict();

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY ? process.env.VAPID_PUBLIC_KEY : null;
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
}
export type PushSender = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, body: string) => Promise<unknown>;

const defaultSender: PushSender = (sub, body) =>
  sendNotification(sub, body, {
    vapidDetails: { subject: process.env.VAPID_SUBJECT ?? "mailto:admin@example.com", publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! },
    TTL: 60 * 60,
  });

/**
 * Pushes to every device of a user who wants this category. A subscription the
 * push service reports gone (404 or 410) is deleted. Never throws on a send
 * failure. Does nothing when VAPID keys are not configured.
 */
export async function sendPushToUser(userId: string, category: PushCategory, payload: PushPayload, sender?: PushSender): Promise<{ sent: number; removed: number }> {
  if (!vapidPublicKey() && !sender) return { sent: 0, removed: 0 };
  const user = await User.findById(userId).select("notificationPrefs").lean();
  if (!user || !resolvePrefs(user.notificationPrefs)[category]) return { sent: 0, removed: 0 };
  const subs = await PushSubscription.find({ userId }).lean();
  const send = sender ?? defaultSender;
  // The text is clipped; balances and ledger details are never put in a push.
  const body = JSON.stringify({ title: payload.title.slice(0, 80), body: payload.body.slice(0, 200), url: payload.url.startsWith("/") ? payload.url : "/", category });
  let sent = 0;
  let removed = 0;
  for (const s of subs) {
    try {
      await send({ endpoint: s.endpoint, keys: s.keys }, body);
      sent++;
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await PushSubscription.deleteOne({ _id: s._id });
        removed++;
      } else {
        log.warn({ err, status }, "push send failed");
      }
    }
  }
  return { sent, removed };
}
