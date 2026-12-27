import { z } from "zod";
import { API_SCOPES, WEBHOOK_EVENTS } from "@/lib/developer-options";
import { contactSchema } from "@/lib/validators/contact";
import { loginSchema, registerSchema } from "@/lib/validators/auth";
import { REJECT_REASON_MAX, REJECT_REASON_MIN, submissionSchema } from "@/lib/validators/submission";
import { taskSchema } from "@/lib/validators/task";
import { withdrawalSchema } from "@/lib/validators/withdrawal";
import { payoutSchema, profileSchema, skillsSchema } from "@/lib/worker-verification";
import { RESPONSES, type ResponseSpec } from "./responses";

/** Who may call an operation. Mirrors docs/security-routes.md. */
export type Auth = "public" | "session" | "worker" | "buyer" | "staff" | "bearer" | "apiKey";

export interface Operation {
  tag: string;
  summary: string;
  auth: Auth;
  /** The JSON request body. Schemas imported from the validators are the very ones the routes use. */
  body?: z.ZodType;
  /** Query parameters: name -> description. */
  query?: Record<string, string>;
  /** Set when the request needs an Idempotency-Key header (money-moving calls). */
  idempotent?: boolean;
  /** Extra notes shown in the docs. */
  notes?: string;
  /** Multipart upload instead of JSON. */
  upload?: boolean;
  /** What the operation answers with, field by field. Set from `RESPONSES` (responses.ts); left out means "described by status only". */
  response?: ResponseSpec;
}

const idea = z.object({ idea: z.string().trim().min(10).max(500) });
const ask = z.object({ question: z.string().trim().min(3).max(500) });
const feedback = z.object({ question: z.string().max(600), answer: z.string().max(4000), helpful: z.boolean() });
const ticket = z.object({ message: z.string().min(5).max(2000), conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(4000) })).max(20).optional() });
const forgot = z.object({ email: z.string().max(254) });
const reset = z.object({ token: z.string(), password: z.string().min(6).max(128) });
const recoEvent = z.object({ list: z.enum(["recommended", "latest"]), type: z.enum(["impression", "click"]), taskIds: z.array(z.string()).min(1).max(20) });
const privacy = z.object({ hideLastSeen: z.boolean() });
const reasonText = z.string().min(REJECT_REASON_MIN).max(REJECT_REASON_MAX);
const statusChange = z.object({ action: z.enum(["approve", "reject"]), reason: reasonText.optional().describe("Required to reject: the worker reads it.") });
const confirmPayment = z.object({ paymentId: z.string() });
const dispute = z.object({ submissionId: z.string(), statement: z.string().min(30), evidence: z.array(z.string().url()).max(5).optional() });
const createSession = z.object({ packageId: z.string(), gateway: z.enum(["stripe", "bkash", "sslcommerz"]) });
const changePassword = z.object({ currentPassword: z.string(), newPassword: z.string().min(6) });
const createKeyBody = z.object({ name: z.string().min(1).max(60), scopes: z.array(z.enum(API_SCOPES)).min(1) });
const createHookBody = z.object({ url: z.string().url().describe("A public https URL"), events: z.array(z.enum(WEBHOOK_EVENTS)).min(1) });
const rejectBody = z.object({ reason: reasonText.describe("The worker reads it.") });
const profilePatch = z.object({ name: z.string(), image: z.string().optional(), about: z.string().optional() });

/**
 * Every operation of the public API: all of /api/v1 except /api/v1/admin (internal) and the provider
 * callbacks, plus the health probes. A test fails when a route exists without an entry here, and when
 * the committed docs/openapi.json differs from what this registry generates.
 */
export const OPERATIONS: Record<string, Operation> = {
  // ---- account
  "POST /api/v1/auth/register": { tag: "Account", summary: "Create an account", auth: "public", body: registerSchema, notes: "Limited per IP and device. The answer is 201 whether or not the address (or the same Gmail inbox, ignoring dots and +tags) already has an account, so it cannot be used to find out who is registered; the owner of a taken address gets an email instead. A new account is sent a verification link and gets its sign-up coins only when it is confirmed." },
  "POST /api/v1/auth/verify-email": { tag: "Account", summary: "Confirm an email address with the emailed token", auth: "public", body: z.object({ token: z.string() }), notes: "A token works once and expires after 24 hours. Confirming posts the sign-up coins. 600 attempts per IP per hour." },
  "GET /api/v1/auth/email-verification": { tag: "Account", summary: "Whether the signed-in account has confirmed its email address", auth: "session" },
  "POST /api/v1/auth/email-verification": { tag: "Account", summary: "Send the signed-in account a new verification link", auth: "session", notes: "The previous link stops working. 3 per hour per account." },
  "POST /api/v1/auth/login": { tag: "Account", summary: "Sign in for the mobile app and get a bearer token", auth: "public", body: loginSchema, notes: "Same limits as the web form: 5 attempts per account and 30 per IP in 15 minutes (429 with Retry-After)." },
  "GET /api/v1/auth/me": { tag: "Account", summary: "The signed-in user's claims, from a bearer token", auth: "bearer" },
  "GET /api/v1/auth/google/mobile-token": { tag: "Account", summary: "Exchange a Google sign-in for a bearer token (mobile)", auth: "public" },
  "POST /api/v1/auth/forgot-password": { tag: "Account", summary: "Email a password-reset link", auth: "public", body: forgot, notes: "Always answers ok, whether or not the address has an account. 3 per address and 10 per IP per hour." },
  "POST /api/v1/auth/reset-password": { tag: "Account", summary: "Set a new password with an emailed token", auth: "public", body: reset, notes: "A token works once and expires after an hour." },
  "POST /api/v1/user/change-password": { tag: "Account", summary: "Change your password", auth: "session", body: changePassword },
  "GET /api/v1/calls/ice": { tag: "Account", summary: "STUN and short-lived TURN servers for a call", auth: "session" },
  "POST /api/v1/navigator": { tag: "Account", summary: "Turn a command into navigation steps", auth: "public", body: z.object({ text: z.string(), currentRoute: z.string().optional() }), notes: "Returns validated UI steps (navigate, scroll, open dialog, focus, filter) or the closest pages. It never changes data." },
  "GET /api/v1/push/config": { tag: "Account", summary: "The public VAPID key for web push (null when not set up)", auth: "session" },
  "POST /api/v1/push/subscribe": { tag: "Account", summary: "Save this device's web-push subscription", auth: "session", body: z.object({ endpoint: z.string(), keys: z.object({ p256dh: z.string(), auth: z.string() }) }), notes: "Only the browsers' own push services are accepted as endpoints. At most 10 devices per user." },
  "DELETE /api/v1/push/subscribe": { tag: "Account", summary: "Remove this device's web-push subscription", auth: "session", body: z.object({ endpoint: z.string() }) },
  "GET /api/v1/notification-settings": { tag: "Account", summary: "Which push notifications you want", auth: "session" },
  "PATCH /api/v1/notification-settings": { tag: "Account", summary: "Turn chat, approvals, payouts or promotions push on or off", auth: "session", body: z.object({ chat: z.boolean().optional(), approvals: z.boolean().optional(), payouts: z.boolean().optional(), promotions: z.boolean().optional() }) },
  "POST /api/mcp": { tag: "MCP", summary: "MCP server (Streamable HTTP, JSON-RPC)", auth: "apiKey", notes: "Model Context Protocol endpoint. Send an API key as a Bearer token; the key's scopes decide which tools are listed and callable. See docs/mcp.md." },
  "GET /api/mcp": { tag: "MCP", summary: "MCP server (stream endpoint)", auth: "apiKey" },
  "DELETE /api/mcp": { tag: "MCP", summary: "MCP server (end a session; stateless, so nothing to end)", auth: "apiKey" },
  "GET /api/v1/tasks/bulk": { tag: "Tasks", summary: "Download the bulk-creation CSV template", auth: "public" },
  "POST /api/v1/tasks/bulk": { tag: "Tasks", summary: "Preview or post a CSV of tasks, all or nothing", auth: "buyer", body: z.object({ csv: z.string(), mode: z.enum(["preview", "confirm"]), batchId: z.string().optional() }), notes: "At most 500 rows. `confirm` needs a `batchId`; repeating it posts once. One bad row or too few coins posts nothing." },
  "GET /api/v1/task-templates": { tag: "Tasks", summary: "Platform and own task templates", auth: "buyer" },
  "POST /api/v1/task-templates": { tag: "Tasks", summary: "Save a task as a template", auth: "buyer", body: z.object({ name: z.string(), data: z.object({ title: z.string(), details: z.string(), submissionInfo: z.string() }) }) },
  "DELETE /api/v1/task-templates/{id}": { tag: "Tasks", summary: "Delete an own template", auth: "buyer" },
  "POST /api/v1/locale": { tag: "Account", summary: "Choose the language (en or bn)", auth: "public", body: z.object({ locale: z.enum(["en", "bn"]) }) },
  "GET /api/v1/user/profile": { tag: "Account", summary: "Your profile", auth: "session" },
  "PATCH /api/v1/user/profile": { tag: "Account", summary: "Update your profile", auth: "session", body: profilePatch },
  "GET /api/v1/user/privacy": { tag: "Account", summary: "Your chat privacy setting", auth: "session" },
  "PATCH /api/v1/user/privacy": { tag: "Account", summary: "Hide or show your last-seen time", auth: "session", body: privacy },
  "GET /api/v1/socket-token": { tag: "Account", summary: "A 10-minute token for the realtime chat server", auth: "session" },
  "POST /api/v1/contact": { tag: "Support", summary: "Send a message to the team", auth: "public", body: contactSchema, notes: "5 per IP per hour." },
  // ---- tasks
  "GET /api/v1/tasks": { tag: "Tasks", summary: "List open tasks", auth: "public", query: { page: "Page number, from 1", limit: "Page size (default 12)", search: "Words in the title", category: "One category", minPayout: "Smallest reward in coins", sort: "Sort field, default -createdAt", buyerOnly: "With a buyer session, list only your own tasks" } },
  "POST /api/v1/tasks": { tag: "Tasks", summary: "Post a task and fund it", auth: "buyer", body: taskSchema, idempotent: true, notes: "The reward for every slot is held in escrow. 400 when the buyer cannot afford it." },
  "GET /api/v1/tasks/{id}": { tag: "Tasks", summary: "One task", auth: "public", notes: "The buyer's email is redacted for everyone but the buyer. `canTranslate` is true when someone is signed in and an AI model is set up." },
  "POST /api/v1/tasks/{id}/translate": { tag: "Tasks", summary: "The text of a task in English or Bangla (AI)", auth: "session", body: z.object({ to: z.enum(["en", "bn"]) }), notes: "Kept per language until the task's text changes. 20 new translations per user per day. The buyer's own text is not changed." },
  "PUT /api/v1/tasks/{id}": { tag: "Tasks", summary: "Edit your task", auth: "buyer", body: taskSchema, notes: "A higher cost is charged, a lower one refunded. A full task opens again when slots are added. A finished task (deleted, or past its deadline) is a 409." },
  "DELETE /api/v1/tasks/{id}": { tag: "Tasks", summary: "Delete your open or blocked task and get back the coins of unfilled slots", auth: "buyer" },
  "POST /api/v1/tasks/{id}/view": { tag: "Tasks", summary: "Record that a worker opened the task (starts the minimum-time clock)", auth: "worker" },
  "POST /api/v1/tasks/draft": { tag: "Tasks", summary: "Draft a task from a rough idea with AI", auth: "buyer", body: idea, notes: "Returns a draft or a policy problem; nothing is created. 20 per buyer per day." },
  "GET /api/v1/tasks/search": { tag: "Tasks", summary: "Smart search: by meaning and by words, or by words only when no embeddings model is configured", auth: "worker", query: { q: "The search text, at least 2 characters" } },
  "GET /api/v1/tasks/recommended": { tag: "Tasks", summary: "Recommended for you", auth: "worker" },
  "POST /api/v1/tasks/reco-events": { tag: "Tasks", summary: "Log impressions and clicks on recommendation lists", auth: "worker", body: recoEvent },
  // ---- submissions
  "GET /api/v1/submissions": { tag: "Submissions", summary: "Your submissions (a worker's own, or those on a buyer's tasks)", auth: "session", query: { status: "pending, approved, rejected or all", page: "Page number", limit: "Page size" } },
  "POST /api/v1/submissions": { tag: "Submissions", summary: "Submit proof for a task", auth: "worker", body: submissionSchema, idempotent: true, notes: "Proof is a picture (`proofImageUrl`, uploaded through this API), at least one link, or both. Refused with 403 until the worker is approved, below the task's minimum level, or over the daily earning limit." },
  "PATCH /api/v1/submissions/{id}/status": { tag: "Submissions", summary: "Approve or reject a submission", auth: "buyer", body: statusChange, notes: "Approving pays the worker once. Rejecting holds the reward for the dispute window." },
  "POST /api/v1/submissions/{id}/accept-rejection": { tag: "Submissions", summary: "Accept a rejection and release the held reward back", auth: "worker" },
  // ---- disputes
  "GET /api/v1/disputes": { tag: "Disputes", summary: "Your disputes", auth: "session" },
  "POST /api/v1/disputes": { tag: "Disputes", summary: "Appeal a rejection", auth: "worker", body: dispute },
  "POST /api/v1/disputes/{id}/buyer-statement": { tag: "Disputes", summary: "The buyer's reply (once, within 48 hours)", auth: "buyer", body: z.object({ statement: z.string().min(10) }) },
  "POST /api/v1/disputes/{id}/withdraw": { tag: "Disputes", summary: "Withdraw your appeal", auth: "worker" },
  // ---- money
  "GET /api/v1/payments/packages": { tag: "Money", summary: "Coin packages for sale", auth: "public" },
  "POST /api/v1/payments/create-session": { tag: "Money", summary: "Start buying coins", auth: "buyer", body: createSession, idempotent: true },
  "POST /api/v1/payments/confirm": { tag: "Money", summary: "Confirm a payment after returning from the gateway", auth: "buyer", body: confirmPayment, notes: "The payment is verified with the provider before any coin is credited." },
  "GET /api/v1/payments/history": { tag: "Money", summary: "Your payments", auth: "buyer" },
  "POST /api/v1/payments/stripe/webhook": { tag: "Money", summary: "Stripe webhook", auth: "public", notes: "Signature-verified. For Stripe only, not for clients." },
  "POST /api/v1/payments/admin-confirm": { tag: "Staff", summary: "Confirm a payment by hand", auth: "staff", notes: "Admin only, needs two-factor step-up." },
  "GET /api/v1/wallet/transactions": { tag: "Money", summary: "Your coin history (ledger entries)", auth: "session", query: { cursor: "From the previous page", limit: "Page size" } },
  "GET /api/v1/withdrawals": { tag: "Withdrawals", summary: "Your withdrawal requests", auth: "worker" },
  "POST /api/v1/withdrawals": { tag: "Withdrawals", summary: "Request a withdrawal", auth: "worker", body: withdrawalSchema, idempotent: true, notes: "Needs an approved worker. Coins are set aside at once; confirm by the emailed link within 30 minutes. A worker who switched on the two-step code sends it in the `X-MFA-Code` header." },
  "POST /api/v1/withdrawals/{id}/confirm": { tag: "Withdrawals", summary: "Confirm a withdrawal with the emailed token", auth: "worker", body: z.object({ token: z.string() }) },
  "POST /api/v1/withdrawals/{id}/resend": { tag: "Withdrawals", summary: "Send the confirmation email again", auth: "worker" },
  "POST /api/v1/withdrawals/{id}/cancel": { tag: "Withdrawals", summary: "Cancel a request and get the coins back", auth: "worker" },
  "PATCH /api/v1/withdrawals/{id}/approve": { tag: "Staff", summary: "Approve a withdrawal", auth: "staff", notes: "Admin only, two-factor step-up, audited." },
  "POST /api/v1/withdrawals/{id}/pay": { tag: "Staff", summary: "Mark a withdrawal paid with its transaction ID", auth: "staff", notes: "Admin only, two-factor step-up, audited." },
  // ---- trust, limits and verification
  "GET /api/v1/user/trust": { tag: "Workers", summary: "Your trust score and level, explained", auth: "worker" },
  "GET /api/v1/user/earning-limits": { tag: "Workers", summary: "What you may still earn today", auth: "worker" },
  "GET /api/v1/worker/mfa": { tag: "Workers", summary: "Whether withdrawals ask you for a two-step code", auth: "worker" },
  "POST /api/v1/worker/mfa": { tag: "Workers", summary: "Start setting the code up: a QR image and the key", auth: "worker" },
  "PUT /api/v1/worker/mfa": { tag: "Workers", summary: "Confirm with a code from the app; returns the recovery codes once", auth: "worker", body: z.object({ code: z.string().max(32) }) },
  "DELETE /api/v1/worker/mfa": { tag: "Workers", summary: "Switch the code off (needs a code)", auth: "worker", body: z.object({ code: z.string().max(32) }) },
  "GET /api/v1/worker/application": { tag: "Workers", summary: "Your verification application", auth: "worker" },
  "PUT /api/v1/worker/application/step/{step}": { tag: "Workers", summary: "Save one step of the application (profile, payout or skills)", auth: "worker", body: z.union([profileSchema, payoutSchema, skillsSchema]), notes: "The body depends on the step: profile, payout or skills." },
  "POST /api/v1/worker/application/document": { tag: "Workers", summary: "Upload the ID document or selfie to private storage", auth: "worker", upload: true, query: { kind: "id or selfie" }, notes: "JPG, PNG, WebP (or PDF for the ID), at most 4 MB, checked by content." },
  "POST /api/v1/worker/application/submit": { tag: "Workers", summary: "Send the application for review", auth: "worker" },
  // ---- messages and notifications
  "GET /api/v1/messages": { tag: "Messages", summary: "Your conversations", auth: "session" },
  "GET /api/v1/messages/{conversationId}": { tag: "Messages", summary: "The messages of one conversation you are in", auth: "session" },
  "GET /api/v1/notifications": { tag: "Messages", summary: "Your notifications", auth: "session" },
  "POST /api/v1/notifications/read-all": { tag: "Messages", summary: "Mark all notifications read", auth: "session" },
  // ---- the public API (API keys) and its management
  "GET /api/v1/api-keys": { tag: "Developers", summary: "Your API keys (never the key itself)", auth: "buyer" },
  "POST /api/v1/api-keys": { tag: "Developers", summary: "Create an API key", auth: "buyer", body: createKeyBody, notes: "The key (th_live_ and 64 hex characters) is in this answer only; only its hash is stored. At most 5 active keys." },
  "DELETE /api/v1/api-keys/{id}": { tag: "Developers", summary: "Revoke an API key at once", auth: "buyer" },
  "GET /api/v1/webhooks": { tag: "Developers", summary: "Your webhook endpoints", auth: "buyer" },
  "POST /api/v1/webhooks": { tag: "Developers", summary: "Add a webhook endpoint", auth: "buyer", body: createHookBody, notes: "Public https URLs only: localhost and private or internal addresses are refused. The signing secret is in this answer only. At most 5 endpoints. Each event arrives as a POST with the JSON body { id, type, created, data } and the header TaskHub-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of \"<t>.<raw body>\" with the secret>. Compare it in constant time and refuse a time older than 5 minutes. Answer with any 2xx; anything else is tried again, 13 times in about 20 hours." },
  "DELETE /api/v1/webhooks/{id}": { tag: "Developers", summary: "Remove a webhook endpoint", auth: "buyer" },
  "POST /api/v1/webhooks/{id}/test": { tag: "Developers", summary: "Send a test event (ping) to a webhook endpoint", auth: "buyer", notes: "Sent at once and only once. The answer says how your server answered." },
  "GET /api/v1/webhook-deliveries": { tag: "Developers", summary: "The delivery log (30 days)", auth: "buyer", query: { limit: "Up to 100" } },
  "POST /api/v1/webhook-deliveries/{id}/redeliver": { tag: "Developers", summary: "Send a delivery again", auth: "buyer", notes: "Tried at once; when that fails, again later like a new one. The answer says how the first try ended." },
  "GET /api/v1/external/tasks": { tag: "External API", summary: "List your tasks (newest first, cursor pagination)", auth: "apiKey", query: { status: "open, closed, blocked or archived", limit: "1 to 100, default 20", cursor: "nextCursor from the previous page" }, notes: "Scope tasks:read." },
  "POST /api/v1/external/tasks": { tag: "External API", summary: "Post a task and fund it", auth: "apiKey", body: taskSchema, idempotent: true, notes: "Scope tasks:write. The reward for every slot is held in escrow. Answers 402 when you cannot afford it and 422 with the invalid fields." },
  "GET /api/v1/external/tasks/{id}": { tag: "External API", summary: "One of your tasks", auth: "apiKey", notes: "Scope tasks:read. Someone else's task is a 404." },
  "POST /api/v1/external/tasks/{id}/close": { tag: "External API", summary: "Close an open or blocked task and get back the coins of unfilled slots", auth: "apiKey", idempotent: true, notes: "Scope tasks:write." },
  "GET /api/v1/external/submissions": { tag: "External API", summary: "List submissions on your tasks", auth: "apiKey", query: { status: "pending, approved or rejected", taskId: "One task", limit: "1 to 100, default 20", cursor: "nextCursor from the previous page" }, notes: "Scope submissions:read. Worker emails are never returned." },
  "GET /api/v1/external/submissions/{id}": { tag: "External API", summary: "One submission on your tasks", auth: "apiKey", notes: "Scope submissions:read." },
  "POST /api/v1/external/submissions/{id}/approve": { tag: "External API", summary: "Approve a pending submission and pay the worker", auth: "apiKey", idempotent: true, notes: "Scope submissions:review. Pays once, even if called twice at the same moment." },
  "POST /api/v1/external/submissions/{id}/reject": { tag: "External API", summary: "Reject a pending submission", auth: "apiKey", body: rejectBody, idempotent: true, notes: "Scope submissions:review. The reward is held for the dispute window, so the worker can appeal." },
  // ---- help
  "POST /api/v1/help/ask": { tag: "Help", summary: "Ask the help assistant", auth: "session", body: ask, notes: "Answers only from the help articles, with citations, or says it does not know. 20 per user per day." },
  "POST /api/v1/help/stream": { tag: "Help", summary: "Ask the help assistant, streamed", auth: "session", body: ask, notes: "The same as /api/v1/help/ask (same checks, same 20 a day, same statuses before the stream opens), answered as Server-Sent Events: `delta` (text), `reset`, `citations`, `done` (final text, declined flag, usage) or `error` (a code). The text in `done` is the final answer; replace what was shown with it." },
  "POST /api/v1/help/feedback": { tag: "Help", summary: "Thumbs up or down on an answer", auth: "session", body: feedback },
  "GET /api/v1/help/ticket": { tag: "Help", summary: "Your support requests and the replies to them", auth: "session", notes: "Your 20 newest requests, each with the replies from support, your follow-ups, the whole thread in time order and how many replies you have not read yet (`unread`; `unread` at the top is the total). The attached chat is not returned." },
  "GET /api/v1/help/ticket/{id}": { tag: "Help", summary: "One of your support requests with its thread", auth: "session", notes: "404 for a ticket that is not yours. Reading does not mark it read." },
  "POST /api/v1/help/ticket/{id}/read": { tag: "Help", summary: "Mark the replies on your support request as read", auth: "session" },
  "POST /api/v1/help/ticket/{id}/reply": { tag: "Help", summary: "Answer support on your own open request", auth: "session", body: z.object({ message: z.string().min(2).max(2000) }), notes: "At most 20 follow-ups per request and 20 an hour. A resolved request is refused (409)." },
  "POST /api/v1/help/ticket": { tag: "Help", summary: "Contact support with your chat attached", auth: "session", body: ticket },
  // ---- misc
  "GET /api/v1/categories": { tag: "Tasks", summary: "Task categories", auth: "public" },
  "GET /api/v1/leaderboard/weekly": { tag: "Workers", summary: "This week's top 10 earners (Dhaka week) and your own rank", auth: "public", notes: "Only level Regular and above appear; coins from linked buyers do not count. With a worker session the answer includes `you`." },
  "GET /api/v1/user/referrals": { tag: "Workers", summary: "Your referral code and link, and what it has earned", auth: "session", notes: "A referral pays only after the invited person does real activity and a 7-day hold, and never when the two accounts look like one person." },
  "GET /api/v1/user/badges": { tag: "Workers", summary: "Your badges and streak", auth: "worker", notes: "Evaluates the badge rules first, so a badge earned a moment ago is included." },
  "GET /api/v1/leaderboard": { tag: "Workers", summary: "Top 100 active workers", auth: "public" },
  "POST /api/v1/uploads/imgbb": { tag: "Support", summary: "Upload a picture (JPEG, PNG, WebP or GIF, 4 MB). It is written again without its hidden data", auth: "session", upload: true },
  "POST /api/v1/csp-report": { tag: "Operations", summary: "Receive a browser's Content-Security-Policy violation report", auth: "public", notes: "Sent by browsers, not by API clients: accepts `application/csp-report` (report-uri) and `application/reports+json` (report-to), up to 16 KiB, 60 per IP per minute. Stores nothing: one log line and one counter per violation, with query strings and fragments removed from URLs. 204 for any well-formed report, 400 for anything else." },
  "GET /api/openapi": { tag: "Operations", summary: "This API as an OpenAPI 3.1 document", auth: "public" },
  "GET /api/health": { tag: "Operations", summary: "Liveness: uptime and version", auth: "public" },
  "GET /api/health/ready": { tag: "Operations", summary: "Readiness: whether MongoDB and Redis answer", auth: "public" },
};

// Attach the response descriptions (written in responses.ts, next to the schemas they use).
for (const [key, spec] of Object.entries(RESPONSES)) {
  const op = OPERATIONS[key];
  if (!op) throw new Error(`responses.ts describes "${key}", which is not in OPERATIONS`);
  op.response = spec;
}

/** Routes that exist but are deliberately not in the public spec, with the reason. */
export const EXCLUDED: Record<string, string> = {
  "/api/auth/[...nextauth]": "Auth.js handler, documented by Auth.js",
  "/api/auth/me": "Legacy path of /api/v1/auth/me",
  "/api/bkash/callback": "Payment provider redirect, not for clients",
  "/api/sslcommerz/cancel": "Payment provider redirect, not for clients",
  "/api/sslcommerz/fail": "Payment provider redirect, not for clients",
  "/api/sslcommerz/ipn": "Payment provider notification, not for clients",
  "/api/sslcommerz/success": "Payment provider redirect, not for clients",
  "/api/metrics": "Internal Prometheus endpoint, token-protected and not served through Nginx",
  "/api/cron/jobs": "Internal, called by the hosting platform's scheduler with CRON_SECRET, not for clients",
};
/** Everything under these prefixes is internal (admin screens) and not part of the public API. */
export const INTERNAL_PREFIXES = ["/api/v1/admin/"];
