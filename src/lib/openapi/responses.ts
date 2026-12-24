import { z } from "zod";
import { API_SCOPES, WEBHOOK_EVENTS } from "@/lib/developer-options";
import { templateDataSchema } from "@/lib/task-templates";

/**
 * The JSON each documented operation answers with, written from what the route handlers really return
 * (read from the code, not guessed). The rules:
 *
 * - `z.strictObject` is used where the handler builds the answer field by field (the external API's
 *   `taskView` and `submissionView`, `{ ok: true }`, the wallet page). A field the handler adds later fails
 *   the contract test until it is listed here.
 * - `z.looseObject` (`additionalProperties: true` in the document) is used for a database row that is sent
 *   as it is stored (tasks, submissions, disputes, payments, ...). The stable fields are listed; the rest
 *   (`__v`, internal flags, AI check results, and so on) are allowed but not promised.
 * - A key here must be an operation in `registry.ts` (a test checks it). An operation with no entry is still
 *   described by status only; `docs/public-api.md` and ROADMAP 4.7 say which.
 *
 * `responses.test.ts` runs real handlers and parses their output with these schemas for the operations
 * listed in `VALIDATED_AGAINST_HANDLERS` there.
 */

export interface ExtraResponse {
  description: string;
  schema: z.ZodType;
  /** Default `application/json`. */
  contentType?: string;
}

export interface ResponseSpec {
  /** The success status; 200 when left out. */
  status?: number;
  /** What the success answer says. */
  description?: string;
  /** The JSON body. Leave out for an answer that is not JSON (see `contentType`) or has no fixed shape. */
  schema?: z.ZodType;
  /** Default `application/json`. */
  contentType?: string;
  /** Other statuses this operation answers with, besides the generic error answers every operation has. */
  also?: Record<number, ExtraResponse>;
}

// ---- building blocks

export const oid = z.string().regex(/^[0-9a-f]{24}$/).describe("A MongoDB ObjectId: 24 hex characters.");
/** An ISO 8601 UTC time as `JSON.stringify` writes a Date. (The check is written out so the document does not carry a huge date regex.) */
export const date = z
  .string()
  .refine((s) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(s) && !Number.isNaN(Date.parse(s)), "not an ISO 8601 UTC time")
  .meta({ format: "date-time" });
const int = z.number().int();
const okBody = z.strictObject({ ok: z.literal(true) });
const deliveryOutcome = z.strictObject({ ok: z.literal(true), status: z.enum(["pending", "delivered", "failed"]), lastStatus: z.number().optional().describe("What your server answered; left out when it did not answer") });
const msgAt = z.strictObject({ message: z.string(), createdAt: z.string() });
const ticketView = z.strictObject({ id: oid, message: z.string(), status: z.enum(["open", "closed"]), createdAt: z.string(), unread: int, canReply: z.boolean(), replies: z.array(msgAt), followUps: z.array(msgAt), thread: z.array(z.strictObject({ from: z.enum(["user", "support"]), message: z.string(), createdAt: z.string() })) });

/** The error answer of the website's routes: `{ error }`, with a `code` on some, and for a validation failure `error` holds the field errors. */
export const errorBody = z
  .looseObject({
    error: z.union([z.string(), z.looseObject({})]).describe("A message or code, or the field errors (`formErrors`, `fieldErrors`) of a validation failure."),
    code: z.string().optional().describe("A stable machine code (the list is `ERROR_CODES` in src/lib/error-codes.ts), for example EMAIL_NOT_VERIFIED, DEVICE_NOT_ALLOWED, DAILY_CAP, TOO_FAST. `params` may carry values for a placeholder in the translated text."),
  })
  .describe("The error answer of the website's routes.");

/** RFC 9457 problem details, the error answer of the API-key routes. Extra members (for example `errors` on a 422) are allowed. */
export const problemBody = z
  .looseObject({
    type: z.string().describe("`urn:taskhub:problem:<code>`"),
    title: z.string(),
    status: int,
    detail: z.string().optional(),
    code: z.string().describe("A stable value to switch on, for example invalid_key, insufficient_scope, rate_limited, validation_failed, insufficient_coins, not_found, conflict."),
  })
  .describe("RFC 9457 problem details.");

// ---- stored rows (sent as stored, so loose)

const taskDoc = z.looseObject({
  _id: oid,
  title: z.string(),
  details: z.string(),
  category: z.string().optional(),
  minLevel: z.number().optional().describe("0 to 3; 0 means anyone."),
  devices: z.array(z.enum(["mobile", "desktop"])).optional().describe("Left out means any device."),
  minSeconds: z.number().optional(),
  buyerId: oid,
  buyerName: z.string(),
  buyerEmail: z.string().optional().describe("Only the buyer who owns the task (and staff) get this."),
  requiredWorkers: int,
  filledWorkers: int,
  payableAmount: z.number().describe("Coins paid per approved submission."),
  completionDate: date,
  submissionInfo: z.string(),
  imageUrl: z.string().optional(),
  status: z.enum(["open", "closed", "blocked", "archived"]),
  escrowReleasedAt: date.optional().describe("Set when the coins for the open slots went back (deleted, or past the deadline). The task is finished and cannot be edited."),
  createdAt: date,
  updatedAt: date,
});

const submissionDoc = z.looseObject({
  _id: oid,
  taskId: oid,
  taskTitle: z.string(),
  taskBuyerId: oid,
  taskBuyerName: z.string(),
  workerId: oid,
  workerName: z.string(),
  workerEmail: z.string().optional().describe("Only the worker who made it (and staff) get this."),
  payableAmount: z.number(),
  details: z.string(),
  proofLinks: z.array(z.string()).optional(),
  proofImageUrl: z.string().optional(),
  rejectionReason: z.string().optional(),
  status: z.enum(["pending", "approved", "rejected"]),
  autoApproveAt: date.optional(),
  decidedAt: date.optional(),
  rejectionHold: z
    .looseObject({
      windowEndsAt: date,
      settledAt: date.optional(),
      settledAs: z.enum(["accepted", "window", "buyer_won", "worker_won"]).optional(),
      disputeId: oid.optional().describe("The appeal, or the check that an admin makes without one."),
      autoReview: z.boolean().optional().describe("True while an admin checks the rejection without an appeal and the worker has not added their side."),
    })
    .optional(),
  possibleDuplicateProof: z.boolean().optional().describe("Buyers only, in the list."),
  aiBadge: z.enum(["good", "problem"]).nullable().optional().describe("Buyers only, in the list."),
  aiProblems: z.array(z.string()).optional().describe("Buyers only, in the list."),
  aiUsernameMismatch: z.object({ visible: z.string(), stated: z.string() }).nullable().optional().describe("Buyers only, in the list. Set when the username the AI read in the screenshot differs from the one the worker stated; a signal, never a decision."),
  createdAt: date,
  updatedAt: date,
});

const disputeDoc = z.looseObject({
  _id: oid,
  submissionId: oid,
  taskId: oid,
  workerId: oid,
  buyerId: oid,
  status: z.enum(["open", "under_review", "resolved_worker", "resolved_buyer", "withdrawn"]),
  openedBy: z.enum(["worker", "system"]).optional().describe("`system`: an admin checks this rejection without an appeal, because many earlier ones of the buyer were overturned."),
  workerStatement: z.string().describe("Empty while the worker has not added their side to a check that the system opened."),
  workerStatementAt: date.optional(),
  workerEvidence: z.array(z.string()),
  buyerStatement: z.string().optional(),
  buyerStatementAt: date.optional(),
  adminNote: z.string().optional(),
  createdAt: date,
  resolvedAt: date.optional(),
});

const withdrawalFields = {
  _id: oid,
  workerId: oid,
  workerName: z.string(),
  workerEmail: z.string(),
  coinRequested: z.number(),
  amount: z.number(),
  paymentSystem: z.string(),
  accountNumber: z.string().describe("Masked for a demo admin."),
  status: z.enum(["awaiting_confirmation", "pending", "approved", "paid", "rejected", "cancelled"]),
  reservedAt: date.optional(),
  confirmExpiresAt: date.optional(),
  confirmedAt: date.optional(),
  approvedAt: date.optional(),
  paidAt: date.optional(),
  externalTransactionId: z.string().optional(),
  rejectionReason: z.string().optional(),
  cancelledAt: date.optional(),
  cancelReason: z.string().optional(),
  createdAt: date,
  updatedAt: date,
};
/** What a worker sees: no confirmation token hash, no risk score or flags, no admin IDs. */
const withdrawalWorkerView = z.looseObject(withdrawalFields);
/** What an admin sees (approve and pay answer with the stored withdrawal). */
const withdrawalAdminView = z.looseObject({ ...withdrawalFields, riskScore: z.number().optional(), riskFlags: z.array(z.looseObject({ code: z.string(), level: z.enum(["review", "hold", "high"]), message: z.string() })).optional() });

const paymentDoc = z.looseObject({
  _id: oid,
  userId: oid,
  userEmail: z.string(),
  gateway: z.enum(["stripe", "bkash", "sslcommerz"]),
  coinsPurchased: z.number(),
  amount: z.number().describe("The package price in US dollars."),
  currency: z.string(),
  status: z.enum(["pending", "success", "failed"]),
  paidAt: date.optional(),
  creditedVia: z.string().optional(),
  createdAt: date,
  updatedAt: date,
});

const notificationDoc = z.looseObject({
  _id: oid,
  toUserId: oid,
  toEmail: z.string(),
  message: z.string(),
  actionRoute: z.string().optional(),
  type: z.enum(["info", "success", "warning"]),
  isRead: z.boolean(),
  createdAt: date,
  updatedAt: date,
});

const messageDoc = z.looseObject({
  _id: oid,
  conversationId: z.string(),
  taskId: oid,
  senderId: oid,
  receiverId: oid,
  senderName: z.string(),
  receiverName: z.string().optional(),
  content: z.string(),
  isRead: z.boolean(),
  deliveredAt: date.optional(),
  readAt: date.optional(),
  createdAt: date,
  updatedAt: date,
});

const paged = <K extends string, T extends z.ZodType>(key: K, item: T) =>
  z.strictObject({ [key]: z.array(item), total: int, page: int, pages: int } as { [P in K]: z.ZodArray<T> } & { total: typeof int; page: typeof int; pages: typeof int });

// ---- the external (API-key) API: every field built by `taskView` and `submissionView`

export const externalTask = z.strictObject({
  id: oid,
  title: z.string(),
  details: z.string(),
  category: z.string().nullable(),
  status: z.enum(["open", "closed", "blocked", "archived"]),
  requiredWorkers: int,
  filledWorkers: int,
  payableAmount: z.number(),
  completionDate: date,
  submissionInfo: z.string(),
  minLevel: z.number(),
  minSeconds: z.number(),
  createdAt: date,
});

export const externalSubmission = z.strictObject({
  id: oid,
  taskId: oid,
  taskTitle: z.string(),
  workerId: oid,
  workerName: z.string().describe("Never an email address."),
  status: z.enum(["pending", "approved", "rejected"]),
  payableAmount: z.number(),
  details: z.string(),
  proofLinks: z.array(z.string()),
  proofImageUrl: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  autoApproveAt: date.nullable(),
  createdAt: date,
  decidedAt: date.nullable(),
});

const cursorPage = <T extends z.ZodType>(item: T) => z.strictObject({ data: z.array(item), nextCursor: z.string().nullable().describe("Pass as `cursor` for the next page; null on the last page.") });

const notFound = (what: string): ExtraResponse => ({ description: what, schema: problemBody, contentType: "application/problem+json" });

// ---- other building blocks

const sessionUser = z.strictObject({ id: z.string(), name: z.string(), email: z.string(), photoUrl: z.string().nullable().optional(), role: z.string(), coins: z.number() });
const tokenAnswer = z.strictObject({ token: z.string().describe("A bearer token for `Authorization: Bearer ...`."), user: sessionUser });
const prefs = z.strictObject({ chat: z.boolean(), approvals: z.boolean(), payouts: z.boolean(), promotions: z.boolean() });
const bulkRow = z.looseObject({ line: int, ok: z.boolean(), errors: z.array(z.string()), task: z.looseObject({}).optional() });
const bulkPreview = z.looseObject({ rows: z.array(bulkRow), valid: z.boolean(), totalCost: z.number(), fileErrors: z.array(z.string()), fileProblems: z.array(z.looseObject({ code: z.enum(["empty", "noRows", "missingColumns", "unknownColumns", "tooManyRows"]) })).describe("`fileErrors` as codes, with the `columns` or the number of `rows`.") });
const compactTask = z.looseObject({ _id: oid, title: z.string(), category: z.string().optional(), payableAmount: z.number(), requiredWorkers: int, filledWorkers: int, completionDate: date, imageUrl: z.string().optional(), minLevel: z.number().optional(), createdAt: date, score: z.number() });
const walletItem = z.strictObject({
  id: oid,
  type: z.string().describe("The ledger entry type, for example task_fund, submission_payout, withdrawal_request."),
  amount: z.number().describe("The change to your balance: positive adds coins, negative removes them."),
  createdAt: date,
  taskId: z.string().optional(),
  taskTitle: z.string().optional().describe("Missing when the task was deleted."),
  submissionId: z.string().optional(),
  paymentId: z.string().optional(),
  withdrawalId: z.string().optional(),
  reason: z.string().optional().describe("Only for a correction by an admin (admin_adjustment): why."),
});
const health = z.strictObject({ status: z.literal("ok"), version: z.string(), uptimeSeconds: z.number() });
const check = z.union([z.strictObject({ ok: z.boolean(), ms: z.number() }), z.strictObject({ skipped: z.literal(true) })]);

/** The success answer of each operation, keyed like `OPERATIONS` in registry.ts. */
export const RESPONSES: Record<string, ResponseSpec> = {
  // ---- account
  "POST /api/v1/auth/register": { status: 201, description: "Always this answer for a valid request, whether the account was made or the address was already registered (its owner is told by email).", schema: z.strictObject({ ok: z.literal(true), verificationRequired: z.literal(true) }) },
  "POST /api/v1/auth/verify-email": { schema: okBody },
  "GET /api/v1/auth/email-verification": { schema: z.strictObject({ verified: z.boolean() }) },
  "POST /api/v1/auth/email-verification": { schema: okBody, also: { 409: { description: "The address is already confirmed.", schema: errorBody } } },
  "POST /api/v1/auth/login": { description: "The token and the user.", schema: tokenAnswer },
  "GET /api/v1/auth/me": { description: "The claims in the token.", schema: z.looseObject({ id: z.string(), name: z.string().optional(), email: z.string().optional(), role: z.string().optional(), coins: z.number().optional(), picture: z.string().nullable().optional() }) },
  "GET /api/v1/auth/google/mobile-token": { description: "The token and the user.", schema: tokenAnswer },
  "POST /api/v1/auth/forgot-password": { description: "Always `ok`, whether or not the address has an account.", schema: okBody },
  "POST /api/v1/auth/reset-password": { schema: okBody },
  "POST /api/v1/user/change-password": { schema: okBody },
  "GET /api/v1/calls/ice": {
    description: "STUN servers and, when the server has TURN set up, short-lived TURN credentials.",
    schema: z.strictObject({
      iceServers: z.array(z.strictObject({ urls: z.union([z.string(), z.array(z.string())]), username: z.string().optional(), credential: z.string().optional() })),
      expiresAt: z.number().nullable().describe("Unix seconds when the TURN credentials expire; null without TURN."),
      relay: z.boolean(),
    }),
  },
  "POST /api/v1/navigator": {
    description: "Either a plan (steps for the browser to run) or suggested pages. `actions` have a `type` and fields that depend on it.",
    schema: z.union([
      z.looseObject({ status: z.literal("plan"), actions: z.array(z.looseObject({ type: z.string() })), say: z.string().nullable(), dropped: int }),
      z.looseObject({ status: z.literal("suggest"), say: z.string().nullable(), routes: z.array(z.strictObject({ path: z.string(), title: z.string() })) }),
    ]),
  },
  "GET /api/v1/push/config": { schema: z.strictObject({ publicKey: z.string().nullable().describe("The VAPID public key; null when web push is not set up.") }) },
  "POST /api/v1/push/subscribe": { schema: okBody },
  "DELETE /api/v1/push/subscribe": { schema: okBody },
  "GET /api/v1/notification-settings": { schema: z.strictObject({ prefs }) },
  "PATCH /api/v1/notification-settings": { schema: z.strictObject({ prefs }) },
  "POST /api/v1/locale": { description: "Also sets the language cookie.", schema: z.strictObject({ locale: z.enum(["en", "bn"]) }) },
  "GET /api/v1/user/profile": { schema: z.strictObject({ about: z.string(), tasksPosted: int, workersHired: int }) },
  "PATCH /api/v1/user/profile": { schema: okBody },
  "GET /api/v1/user/privacy": { schema: z.strictObject({ hideLastSeen: z.boolean() }) },
  "PATCH /api/v1/user/privacy": { schema: z.strictObject({ hideLastSeen: z.boolean() }) },
  "GET /api/v1/socket-token": { schema: z.strictObject({ token: z.string(), expiresIn: z.number().describe("Seconds.") }) },
  "POST /api/v1/csp-report": { status: 204, description: "The report was well formed (it may have been ignored if it was not a CSP violation)." },
  "POST /api/v1/contact": { status: 201, schema: z.strictObject({ success: z.literal(true), message: z.string() }) },

  // ---- tasks
  "GET /api/v1/tasks": { description: "A page of tasks. `total` and `pages` count all matches.", schema: paged("tasks", taskDoc) },
  "POST /api/v1/tasks": { status: 201, description: "The task as stored.", schema: taskDoc, also: { 400: { description: "`error` is `INSUFFICIENT_COINS` when the buyer cannot afford the escrow, or the field errors.", schema: errorBody } } },
  "GET /api/v1/tasks/{id}": { schema: taskDoc, also: { 404: { description: "No task with that ID.", schema: errorBody } } },
  "PUT /api/v1/tasks/{id}": { description: "The task as stored after the edit.", schema: taskDoc },
  "DELETE /api/v1/tasks/{id}": { schema: okBody },
  "POST /api/v1/tasks/{id}/view": { schema: okBody },
  "POST /api/v1/tasks/draft": {
    description: "A draft, or a policy problem. Nothing is created. `draft` has the form fields.",
    schema: z.looseObject({ draft: z.looseObject({}).optional(), policyIssue: z.unknown().optional() }),
  },
  "GET /api/v1/tasks/search": { schema: z.strictObject({ results: z.array(compactTask), embeddingModel: z.string(), mode: z.enum(["semantic", "keywords"]).describe("`keywords` when no embeddings model is configured: the results are plain keyword matches.") }) },
  "GET /api/v1/tasks/recommended": { schema: z.strictObject({ source: z.enum(["newest", "profile"]).describe("`newest` when there is no history to learn from yet."), tasks: z.array(compactTask) }) },
  "POST /api/v1/tasks/reco-events": { schema: okBody },
  "GET /api/v1/tasks/bulk": { description: "The CSV template.", contentType: "text/csv", schema: z.string() },
  "POST /api/v1/tasks/bulk": {
    status: 201,
    description: "`mode: confirm`: the tasks were created.",
    schema: z.strictObject({ created: int, taskIds: z.array(oid), totalCost: z.number() }),
    also: {
      200: { description: "`mode: preview`: the file was checked, nothing was saved.", schema: bulkPreview.extend({ maxRows: int }) },
      422: { description: "`mode: confirm` with a bad row: nothing was created. `preview` shows the errors per row.", schema: z.looseObject({ error: z.literal("BATCH_INVALID"), preview: bulkPreview }) },
    },
  },
  "GET /api/v1/task-templates": { schema: z.strictObject({ platform: z.array(z.strictObject({ id: z.string(), name: z.string(), data: templateDataSchema })), own: z.array(z.strictObject({ id: oid, name: z.string(), data: z.looseObject({}) })) }) },
  "POST /api/v1/task-templates": { status: 201, schema: z.strictObject({ id: oid, name: z.string(), data: z.looseObject({}) }) },
  "DELETE /api/v1/task-templates/{id}": { schema: okBody },
  "GET /api/v1/categories": { schema: z.strictObject({ categories: z.array(z.strictObject({ _id: oid, name: z.string(), icon: z.string() })) }) },

  // ---- submissions
  "GET /api/v1/submissions": { description: "A page of submissions. A worker gets their own, a buyer gets those on their tasks.", schema: paged("submissions", submissionDoc) },
  "POST /api/v1/submissions": {
    status: 201,
    description: "The submission as stored.",
    schema: submissionDoc,
    also: { 403: { description: "Not allowed. `code` is one of DEVICE_NOT_ALLOWED, LEVEL_TOO_LOW, DAILY_CAP (with `cap`, `used`, `resetsAt`), or the worker is not approved yet.", schema: errorBody } },
  },
  "PATCH /api/v1/submissions/{id}/status": { description: "The submission as stored after the decision.", schema: submissionDoc },
  "POST /api/v1/submissions/{id}/accept-rejection": { schema: z.strictObject({ ok: z.literal(true), outcome: z.enum(["reopened", "refunded", "shrunk"]).describe("What happened to the task's slot and the held reward.") }) },

  // ---- disputes
  "GET /api/v1/disputes": { schema: z.strictObject({ disputes: z.array(disputeDoc.extend({ submission: z.looseObject({ _id: oid, taskTitle: z.string(), payableAmount: z.number(), rejectionReason: z.string().optional() }).nullable() })) }) },
  "POST /api/v1/disputes": { status: 201, description: "The dispute as stored.", schema: disputeDoc },
  "POST /api/v1/disputes/{id}/buyer-statement": { schema: disputeDoc },
  "POST /api/v1/disputes/{id}/withdraw": { schema: disputeDoc },

  // ---- money
  "GET /api/v1/payments/packages": { schema: z.array(z.strictObject({ id: z.string(), coins: z.number(), price: z.number().describe("US dollars."), label: z.string(), popular: z.boolean().optional() })) },
  "POST /api/v1/payments/create-session": { description: "Where to send the buyer to pay.", schema: z.strictObject({ url: z.string().nullable() }) },
  "POST /api/v1/payments/confirm": { schema: z.strictObject({ status: z.enum(["pending", "success", "failed"]), coins: z.number() }) },
  "GET /api/v1/payments/history": { schema: paged("payments", paymentDoc) },
  "POST /api/v1/payments/stripe/webhook": { schema: okBody },
  "POST /api/v1/payments/admin-confirm": { schema: okBody },
  "GET /api/v1/wallet/transactions": { schema: z.strictObject({ items: z.array(walletItem), nextCursor: z.string().nullable().describe("Pass as `cursor` for the next page; null on the last page.") }) },
  "GET /api/v1/withdrawals": { description: "A page of withdrawals (10 a page). A worker gets their own without the risk fields.", schema: paged("withdrawals", withdrawalAdminView) },
  "POST /api/v1/withdrawals": {
    status: 201,
    description: "The request, as a worker sees it. `emailed` is false when the confirmation email could not be sent (ask for it again with `resend`).",
    schema: withdrawalWorkerView.extend({ emailed: z.boolean() }),
    also: { 422: { description: "Over the daily or weekly limit (`error` is DAILY_LIMIT_REACHED or a message).", schema: errorBody } },
  },
  "POST /api/v1/withdrawals/{id}/confirm": { schema: withdrawalWorkerView },
  "POST /api/v1/withdrawals/{id}/resend": { schema: okBody },
  "POST /api/v1/withdrawals/{id}/cancel": { schema: withdrawalWorkerView },
  "PATCH /api/v1/withdrawals/{id}/approve": { description: "The withdrawal as stored after the decision.", schema: withdrawalAdminView },
  "POST /api/v1/withdrawals/{id}/pay": { schema: withdrawalAdminView },

  // ---- workers
  "GET /api/v1/user/trust": { description: "The score and level, with the parts that make them up.", schema: z.looseObject({ score: z.number(), level: int, levelName: z.string(), history: z.array(z.looseObject({})) }) },
  "GET /api/v1/user/earning-limits": { schema: z.strictObject({ level: int, cap: z.number(), used: z.number(), remaining: z.number(), resetsAt: date }) },
  "GET /api/v1/worker/application": {
    schema: z.strictObject({
      status: z.enum(["unverified", "pending", "approved", "rejected"]),
      attemptsLeft: int,
      rejectionReason: z.string().nullable(),
      steps: z.strictObject({
        profile: z.looseObject({ fullName: z.string().optional(), country: z.string().optional(), birthYear: z.number().optional() }).nullable(),
        payout: z.strictObject({ paymentSystem: z.string(), accountNumber: z.string() }).nullable(),
        skillsNote: z.string().nullable(),
        idDocument: z.boolean().describe("Whether a file was uploaded. The file itself is never returned."),
        selfie: z.boolean(),
      }),
    }),
  },
  "PUT /api/v1/worker/application/step/{step}": { schema: okBody },
  "POST /api/v1/worker/application/document": { schema: okBody },
  "POST /api/v1/worker/application/submit": { schema: okBody },
  "GET /api/v1/leaderboard/weekly": {
    schema: z.strictObject({
      weekKey: z.string(),
      top: z.array(z.strictObject({ rank: int, name: z.string(), coins: z.number() })),
      qualified: int,
      you: z.strictObject({ rank: int, coins: z.number() }).nullable().optional().describe("Only with a worker session; null when you are not on the board."),
    }),
  },
  "GET /api/v1/leaderboard": { schema: z.strictObject({ data: z.array(z.strictObject({ _id: oid, name: z.string(), coinsEarned: z.number(), approvalRate: z.number().describe("Percent, 0 to 100."), rank: int })) }) },
  "GET /api/v1/user/referrals": {
    schema: z.looseObject({
      code: z.string(),
      invited: int,
      qualified: int,
      paid: int,
      coinsEarned: z.number(),
      link: z.string(),
      rules: z.looseObject({ rewardCoins: z.number(), workerApprovals: z.number(), workerNeeds: z.string(), buyerNeeds: z.string(), holdDays: z.number() }),
    }),
  },
  "GET /api/v1/user/badges": {
    schema: z.strictObject({
      badges: z.array(z.strictObject({ id: z.string(), name: z.string(), description: z.string(), earned: z.boolean(), awardedAt: date.nullable() })),
      newlyEarned: z.array(z.unknown()),
      streak: z.strictObject({ longest: int }),
    }),
  },

  // ---- messages and notifications
  "GET /api/v1/messages": {
    schema: z.array(z.strictObject({ conversationId: z.string(), taskId: oid, taskTitle: z.string(), otherUserId: oid, otherUserName: z.string(), otherUserPhoto: z.string().nullable(), lastMessage: z.string(), lastMessageAt: date, unreadCount: int })),
  },
  "GET /api/v1/messages/{conversationId}": { schema: z.array(messageDoc) },
  "GET /api/v1/notifications": { description: "Your 20 newest notifications.", schema: z.array(notificationDoc) },
  "POST /api/v1/notifications/read-all": { schema: okBody },

  // ---- developers
  "GET /api/v1/api-keys": { schema: z.strictObject({ keys: z.array(z.strictObject({ _id: oid, name: z.string(), prefix: z.string(), scopes: z.array(z.enum(API_SCOPES)), lastUsedAt: date.optional(), revokedAt: date.optional(), createdAt: date })) }) },
  "POST /api/v1/api-keys": {
    status: 201,
    description: "The only time the key is shown.",
    schema: z.strictObject({ id: oid, key: z.string().regex(/^th_live_[0-9a-f]{64}$/), prefix: z.string(), scopes: z.array(z.string()), note: z.string() }),
    also: { 409: { description: "You already have 5 active keys.", schema: errorBody } },
  },
  "DELETE /api/v1/api-keys/{id}": { schema: okBody },
  "GET /api/v1/webhooks": { schema: z.strictObject({ endpoints: z.array(z.strictObject({ _id: oid, url: z.string(), events: z.array(z.enum(WEBHOOK_EVENTS)), active: z.boolean(), createdAt: date })) }) },
  "POST /api/v1/webhooks": {
    status: 201,
    description: "The only time the signing secret is shown.",
    schema: z.strictObject({ id: oid, secret: z.string().startsWith("whsec_"), note: z.string() }),
    also: { 409: { description: "You already have 5 endpoints.", schema: errorBody } },
  },
  "DELETE /api/v1/webhooks/{id}": { schema: okBody },
  "POST /api/v1/webhooks/{id}/test": { schema: deliveryOutcome },
  "GET /api/v1/webhook-deliveries": {
    schema: z.strictObject({
      deliveries: z.array(z.strictObject({ _id: oid, endpointId: oid, event: z.string(), status: z.enum(["pending", "delivered", "failed"]), attempts: int, redeliveries: int, lastStatus: z.number().optional(), lastError: z.string().optional(), lastAttemptAt: date.optional(), deliveredAt: date.optional(), createdAt: date })),
    }),
  },
  "POST /api/v1/webhook-deliveries/{id}/redeliver": { schema: deliveryOutcome },

  // ---- the external API (errors are problem+json)
  "GET /api/v1/external/tasks": { description: "Your tasks, newest first.", schema: cursorPage(externalTask) },
  "POST /api/v1/external/tasks": {
    status: 201,
    description: "The task that was posted and funded.",
    schema: externalTask,
    also: {
      402: { description: "`code` insufficient_coins: you cannot afford the escrow.", schema: problemBody, contentType: "application/problem+json" },
      422: { description: "`code` validation_failed; `errors` holds the invalid fields.", schema: problemBody, contentType: "application/problem+json" },
    },
  },
  "GET /api/v1/external/tasks/{id}": { schema: externalTask, also: { 404: notFound("Not found, or not yours.") } },
  "POST /api/v1/external/tasks/{id}/close": { schema: okBody, also: { 404: notFound("Not found, not yours, or no longer open.") } },
  "GET /api/v1/external/submissions": { description: "Submissions on your tasks, newest first.", schema: cursorPage(externalSubmission) },
  "GET /api/v1/external/submissions/{id}": { schema: externalSubmission, also: { 404: notFound("Not found, or not on your tasks.") } },
  "POST /api/v1/external/submissions/{id}/approve": { description: "The submission after approval.", schema: externalSubmission, also: { 404: notFound("No pending submission with that ID on your tasks."), 409: { description: "`code` conflict: it cannot be approved (for example the escrow cannot cover it).", schema: problemBody, contentType: "application/problem+json" } } },
  "POST /api/v1/external/submissions/{id}/reject": { description: "The submission after rejection.", schema: externalSubmission, also: { 404: notFound("No pending submission with that ID on your tasks.") } },

  // ---- help
  "POST /api/v1/help/stream": { description: "A `text/event-stream`. Events: `delta` {text}, `reset` {}, `citations` {citations}, `done` {text, declined, usage}, or `error` {code}. The stream always ends with `done` or `error`.", contentType: "text/event-stream", schema: z.string() },
  "POST /api/v1/help/ask": { schema: z.strictObject({ text: z.string(), citations: z.array(z.strictObject({ docSlug: z.string(), docTitle: z.string(), heading: z.string(), href: z.string() })), declined: z.boolean().describe("True when the assistant said it does not know.") }) },
  "POST /api/v1/help/feedback": { schema: okBody },
  "GET /api/v1/help/ticket": { schema: z.strictObject({ tickets: z.array(ticketView), unread: int }) },
  "GET /api/v1/help/ticket/{id}": { schema: z.strictObject({ ticket: ticketView }), also: { 404: notFound("Not found, or not your request.") } },
  "POST /api/v1/help/ticket/{id}/read": { schema: okBody },
  "POST /api/v1/help/ticket/{id}/reply": { status: 201, schema: okBody },
  "POST /api/v1/help/ticket": { status: 201, schema: z.strictObject({ ok: z.literal(true), ticketId: oid }) },

  // ---- misc
  "POST /api/v1/uploads/imgbb": { schema: z.strictObject({ url: z.string() }) },
  "GET /api/openapi": { description: "This document.", schema: z.looseObject({ openapi: z.string(), info: z.looseObject({}), paths: z.looseObject({}) }) },
  "GET /api/health": { schema: health },
  "GET /api/health/ready": {
    description: "`status` is `ok` when MongoDB (and Redis, when set up) answer.",
    schema: z.strictObject({ status: z.enum(["ok", "error"]), version: z.string(), uptimeSeconds: z.number(), checks: z.looseObject({ mongo: check, redis: check }) }),
    also: { 503: { description: "A check failed; the body has the same shape with `status` error.", schema: z.looseObject({ status: z.literal("error") }) } },
  },
};
