/**
 * Every rate limit in one place. Each limit counts attempts per key in a fixed
 * window, shared by every instance through Redis (or the database, on Vercel
 * without Redis: `countsInDatabase` in ratelimit.ts).
 *
 * `failMode` is what happens when the counters cannot be reached:
 * - `closed`: refuse. For things that must never run unchecked (signing in,
 *   signing up, two-factor codes, withdrawals, AI spend).
 * - `open`: allow. For things where blocking is worse than the risk (chat,
 *   submitting work, uploads). The block is logged either way.
 *
 * Many mobile users in Bangladesh share one IP through their carrier, so IP
 * limits are generous and account limits are strict.
 */
export const LIMITS = {
  /** 5 failed or repeated attempts per account in 15 minutes. */
  login_account: { points: 5, windowSec: 15 * 60, failMode: "closed" },
  /** 30 per IP in 15 minutes. */
  login_ip: { points: 30, windowSec: 15 * 60, failMode: "closed" },
  /** 5 sign-ups per hour per IP and device. */
  signup: { points: 5, windowSec: 60 * 60, failMode: "closed" },
  /** 3 "someone tried to sign up with your address" emails per hour per inbox, so a taken address cannot be used to flood its owner. */
  signup_taken_mail: { points: 3, windowSec: 60 * 60, failMode: "closed" },
  /** 3 verification emails per hour per account (the "send again" button), and a sign-up's first one counts separately. */
  email_verification: { points: 3, windowSec: 60 * 60, failMode: "closed" },
  /** 600 verification-link attempts per hour per IP. Generous on purpose: many people share one carrier IP, and the token is 256 random bits, so guessing it is not the risk. */
  email_verification_ip: { points: 600, windowSec: 60 * 60, failMode: "open" },
  /** 5 two-factor codes per 15 minutes per user (the database lockout is a second line). */
  mfa: { points: 5, windowSec: 15 * 60, failMode: "closed" },
  /** 30 submissions per hour per worker. */
  submit: { points: 30, windowSec: 60 * 60, failMode: "open" },
  /** 3 withdrawal requests per day per worker. */
  withdraw: { points: 3, windowSec: 24 * 60 * 60, failMode: "closed" },
  /** 3 confirmation emails per minute per worker. */
  withdraw_resend: { points: 3, windowSec: 60, failMode: "open" },
  /** 20 chat messages per 10 seconds per user. */
  chat: { points: 20, windowSec: 10, failMode: "open" },
  /** 3 password-reset emails per hour per address, so nobody can flood an inbox. */
  password_reset: { points: 3, windowSec: 60 * 60, failMode: "closed" },
  /** 10 password-reset requests and attempts per hour per IP. */
  password_reset_ip: { points: 10, windowSec: 60 * 60, failMode: "closed" },
  /** 5 contact messages per hour per IP. */
  contact: { points: 5, windowSec: 60 * 60, failMode: "open" },
  /** 60 CSP violation reports per minute per IP. One page can report several; a bad page must not flood the logs. */
  csp_report: { points: 60, windowSec: 60, failMode: "open" },
  /** 5 support tickets per hour per user. */
  support_ticket: { points: 5, windowSec: 60 * 60, failMode: "closed" },
  /** 20 follow-up messages on support tickets per hour per user. */
  support_follow_up: { points: 20, windowSec: 60 * 60, failMode: "closed" },
  /** 20 new API keys and webhook endpoints per hour per buyer. A new endpoint makes our server look up a name. */
  developer_create: { points: 20, windowSec: 60 * 60, failMode: "closed" },
  /** 10 webhook redeliveries and tests per minute per buyer. Each one is a POST from our servers to the buyer's endpoint, so the routes cannot be looped against a third party. */
  webhook_redeliver: { points: 10, windowSec: 60, failMode: "closed" },
  /** 30 smart searches per minute per worker. A new query is one paid embeddings call when a real model is configured. */
  search: { points: 30, windowSec: 60, failMode: "closed" },
  /** 10 image uploads per minute per user. */
  upload: { points: 10, windowSec: 60, failMode: "open" },
  /** 60 navigator commands per hour per user (each is one small AI call, also counted in the daily AI budget). */
  navigator: { points: 60, windowSec: 60 * 60, failMode: "closed" },
  /** 120 task-view and recommendation-event writes per minute per worker (a list page logs a few at a time). */
  task_events: { points: 120, windowSec: 60, failMode: "open" },
  /** 20 AI requests per day per user and feature. */
  ai: { points: 20, windowSec: 24 * 60 * 60, failMode: "closed" },
} as const;

export type LimitName = keyof typeof LIMITS;

/**
 * Without Redis these stay in the memory of each server: they only keep down
 * noise that comes many times a minute, and a database write for every one of
 * them would cost more than it saves.
 */
export const MEMORY_IS_ENOUGH: ReadonlySet<string> = new Set<LimitName>(["chat", "csp_report", "task_events"]);

/** Public API limits per plan (roadmap 5.5): requests per minute for one API key. */
export const API_PLAN_LIMITS = {
  free: { points: 60, windowSec: 60 },
  pro: { points: 600, windowSec: 60 },
} as const;
