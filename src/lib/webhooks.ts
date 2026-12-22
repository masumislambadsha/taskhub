import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { decryptSecret, encryptSecret } from "@/lib/mfa-crypto";
import { checkWebhookUrl, safePost, safeLookup } from "@/lib/net-safety";
import { queueOutbox } from "@/lib/outbox";
import { logger } from "@/lib/logger";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import WebhookDelivery from "@/models/WebhookDelivery";
import WebhookEndpoint, { WEBHOOK_EVENTS, type WebhookEvent } from "@/models/WebhookEndpoint";

const log = logger.child({ module: "webhooks" });

export const MAX_ENDPOINTS = 5;
/** Receivers should reject a timestamp older than this, which stops a captured request from being replayed. */
export const TOLERANCE_SECONDS = 300;

/** `v1` = hex HMAC-SHA256 of "<timestamp>.<body>" with the endpoint's secret. */
export function signPayload(secret: string, timestamp: number, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export function signatureHeader(secret: string, body: string, now = Date.now()): string {
  const t = Math.floor(now / 1000);
  return `t=${t},v1=${signPayload(secret, t, body)}`;
}

/** What a receiver does with the `TaskHub-Signature` header: check the signature (constant time) and the age. */
export function verifyWebhookSignature(secret: string, header: string, body: string, now = Date.now(), toleranceSeconds = TOLERANCE_SECONDS): boolean {
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=") as [string, string]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || typeof parts.v1 !== "string") return false;
  if (Math.abs(now / 1000 - t) > toleranceSeconds) return false;
  const want = Buffer.from(signPayload(secret, t, body));
  const got = Buffer.from(parts.v1);
  return want.length === got.length && timingSafeEqual(want, got);
}

export type CreateEndpointResult =
  | { ok: true; id: string; secret: string }
  | { ok: false; reason: "bad_url" | "bad_events" | "too_many"; message?: string };

/** Registers an endpoint. The signing secret is returned here, once, and stored encrypted. */
export async function createEndpoint(userId: string, url: string, events: string[]): Promise<CreateEndpointResult> {
  const checked = checkWebhookUrl(url);
  if (!checked.ok) return { ok: false, reason: "bad_url", message: checked.reason };
  const uniq = [...new Set(events)];
  if (uniq.length === 0 || !uniq.every((e): e is WebhookEvent => (WEBHOOK_EVENTS as readonly string[]).includes(e))) return { ok: false, reason: "bad_events" };
  if ((await WebhookEndpoint.countDocuments({ userId })) >= MAX_ENDPOINTS) return { ok: false, reason: "too_many" };
  // The address is checked again on every delivery, at the moment of connecting; this early check just gives a clear error.
  if (!(await resolvesPublic(checked.url.hostname))) return { ok: false, reason: "bad_url", message: "That address is not allowed." };
  const secret = `whsec_${randomBytes(24).toString("hex")}`;
  const doc = await WebhookEndpoint.create({ userId, url: checked.url.toString(), secret: encryptSecret(secret), events: uniq });
  return { ok: true, id: String(doc._id), secret };
}

function resolvesPublic(hostname: string): Promise<boolean> {
  return new Promise((resolve) => {
    // Reuses the same lookup (and its private-address refusal) that deliveries use.
    (safeLookup as unknown as (h: string, o: object, cb: (err: Error | null) => void) => void)(hostname.replace(/^\[|\]$/g, ""), { all: true }, (err) => resolve(!err));
  });
}

/**
 * Queues one signed delivery per active endpoint of the buyer that subscribed to the event. The queue
 * is the transactional outbox, so a delivery is retried with backoff until it succeeds or runs out of
 * attempts. `eventKey` identifies the cause (for example `<submissionId>:approved`) so the same event
 * is never queued twice for one endpoint. Never throws: a webhook problem must not break the action.
 */
export async function emitWebhookEvent(userId: string, event: WebhookEvent, data: Record<string, unknown>, eventKey: string): Promise<number> {
  try {
    const endpoints = await WebhookEndpoint.find({ userId, active: true, events: event }).select("_id").lean();
    let queued = 0;
    for (const ep of endpoints) {
      try {
        const delivery = await WebhookDelivery.create({ endpointId: ep._id, userId, event, eventKey, payload: data });
        await queueOutbox({ type: "webhook", payload: { deliveryId: String(delivery._id) }, idempotencyKey: `webhook:${delivery._id}:0` });
        queued++;
      } catch (err) {
        if ((err as { code?: number }).code !== 11000) throw err; // already queued for this endpoint
      }
    }
    return queued;
  } catch (err) {
    log.warn({ err, event, eventKey }, "could not queue webhook events");
    return 0;
  }
}

/**
 * Sends `task.completed` when a task is done: every slot is taken (`filledWorkers >= requiredWorkers`) and no
 * submission on it is still waiting for a decision (pending, or rejected with an unsettled hold that could still
 * give the slot back). Call it after any decision; it checks the state itself, so calling it too early or twice is
 * harmless (the event key `<taskId>:completed` queues it once per endpoint). A task closed at its deadline with
 * open slots is not "completed" and sends nothing. Never throws.
 */
export async function emitTaskCompletedIfDone(taskId: string): Promise<boolean> {
  try {
    const task = await Task.findById(taskId).select("title buyerId requiredWorkers filledWorkers payableAmount").lean();
    if (!task || task.filledWorkers < task.requiredWorkers) return false;
    const undecided = await Submission.countDocuments({
      taskId: task._id,
      $or: [{ status: "pending" }, { status: "rejected", "rejectionHold.windowEndsAt": { $exists: true }, "rejectionHold.settledAt": { $exists: false } }],
    });
    if (undecided > 0) return false;
    const approved = await Submission.countDocuments({ taskId: task._id, status: "approved" });
    const queued = await emitWebhookEvent(
      String(task.buyerId),
      "task.completed",
      { taskId: String(task._id), taskTitle: task.title, requiredWorkers: task.requiredWorkers, approvedSubmissions: approved, payableAmount: task.payableAmount, completedAt: new Date().toISOString() },
      `${task._id}:completed`,
    );
    return queued > 0;
  } catch (err) {
    log.warn({ err, taskId }, "could not check task completion for webhooks");
    return false;
  }
}

/**
 * Sends one delivery. Called by the outbox, so a thrown error means "try again later". The body is
 * `{ id, type, created, data }`; headers carry the event, the delivery ID and the signature.
 */
export async function deliverWebhook(deliveryId: string): Promise<void> {
  const delivery = await WebhookDelivery.findById(deliveryId);
  if (!delivery) return;
  if (delivery.status === "delivered") return; // a repeat of an outbox row that already succeeded
  const endpoint = await WebhookEndpoint.findById(delivery.endpointId).select("+secret");
  if (!endpoint || !endpoint.active) {
    await WebhookDelivery.updateOne({ _id: delivery._id }, { $set: { status: "failed", lastError: "endpoint removed or switched off", lastAttemptAt: new Date() } });
    return; // nothing to retry
  }
  const body = JSON.stringify({ id: String(delivery._id), type: delivery.event, created: delivery.createdAt.toISOString(), data: delivery.payload });
  const headers = {
    "content-type": "application/json",
    "user-agent": "TaskHub-Webhooks/1.0",
    "taskhub-event": delivery.event,
    "taskhub-delivery": String(delivery._id),
    "taskhub-signature": signatureHeader(decryptSecret(endpoint.secret), body),
  };
  // One attempt is recorded once, whatever happens, and only then is a failure thrown so the queue retries.
  let status: number | undefined;
  let failure: string | undefined;
  try {
    const res = await safePost(endpoint.url, body, headers, { timeoutMs: 10_000 });
    status = res.status;
    if (res.status < 200 || res.status >= 300) failure = `the endpoint answered ${res.status}`;
  } catch (err) {
    failure = (err instanceof Error ? err.message : String(err)).slice(0, 300);
  }
  const now = new Date();
  if (!failure) {
    await WebhookDelivery.updateOne({ _id: delivery._id }, { $inc: { attempts: 1 }, $set: { status: "delivered", lastStatus: status, lastAttemptAt: now, deliveredAt: now }, $unset: { lastError: "" } });
    return;
  }
  await WebhookDelivery.updateOne({ _id: delivery._id }, { $inc: { attempts: 1 }, $set: { status: "failed", lastAttemptAt: now, lastError: failure, ...(status !== undefined ? { lastStatus: status } : {}) } });
  throw new Error(failure);
}

/** "Redeliver": queues the same delivery again with a fresh set of attempts. */
export async function redeliver(userId: string, deliveryId: string): Promise<boolean> {
  const delivery = await WebhookDelivery.findOneAndUpdate({ _id: deliveryId, userId }, { $inc: { redeliveries: 1 }, $set: { status: "pending" } }, { returnDocument: "after" });
  if (!delivery) return false;
  await queueOutbox({ type: "webhook", payload: { deliveryId }, idempotencyKey: `webhook:${deliveryId}:${delivery.redeliveries}` });
  return true;
}
