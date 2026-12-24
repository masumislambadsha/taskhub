import mongoose from "mongoose";
import LedgerAccount from "@/models/LedgerAccount";
import TaskView from "@/models/TaskView";
import Task, { type ITaskDoc } from "@/models/Task";
import type { TaskFormData } from "@/lib/validators/task";
import { escrowAccount, userAccount } from "../accounts";
import { InsufficientCoinsError, UnknownAccountError } from "../errors";
import {
  createEscrowAccount,
  ensureEscrowOpen,
  openSlotValue,
  pendingSubmissionValue,
} from "../escrow";
import { postTransaction } from "../post";
import { inLedgerTransaction } from "../run";
import LedgerTransaction from "@/models/LedgerTransaction";
import { queueNotification, type QueuedNotification } from "@/lib/outbox";
import { recordAudit, type AuditContext } from "@/lib/audit";
import { isFinished } from "@/lib/task-state";

export type CreateTaskResult =
  | { ok: true; task: ITaskDoc }
  | { ok: false; reason: "insufficient_coins" };

/**
 * Creates a task and funds its escrow in one transaction:
 * `user -cost, escrow:task:<id> +cost` (key `task-fund:<id>`). If the buyer
 * can't afford it, nothing is created.
 */
export async function createFundedTask(args: {
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  data: TaskFormData;
}): Promise<CreateTaskResult> {
  const { buyerId, buyerName, buyerEmail, data } = args;
  const cost = data.requiredWorkers * data.payableAmount;
  try {
    const task = await inLedgerTransaction(async (session) => {
      const taskId = new mongoose.Types.ObjectId();
      const [created] = await Task.create(
        [{ ...data, _id: taskId, buyerId, buyerName, buyerEmail, filledWorkers: 0 }],
        { session },
      );
      await createEscrowAccount(taskId, session);
      await postTransaction(
        {
          type: "task_fund",
          idempotencyKey: `task-fund:${taskId}`,
          entries: [
            { accountId: userAccount(buyerId), amount: -cost },
            { accountId: escrowAccount(taskId), amount: cost },
          ],
          meta: { taskId: String(taskId) },
          createdBy: buyerId,
        },
        session,
      );
      return created;
    });
    return { ok: true, task };
  } catch (err) {
    if (err instanceof InsufficientCoinsError || err instanceof UnknownAccountError) {
      return { ok: false, reason: "insufficient_coins" };
    }
    throw err;
  }
}

export type UpdateTaskResult =
  | { ok: true; task: ITaskDoc }
  | { ok: false; reason: "not_found" | "finished" | "insufficient_coins" | "escrow_insufficient" | "reward_locked" };

/**
 * Edits a task. The reward per worker cannot be lowered once a worker has opened the task
 * (no bait and switch); raising it is always allowed. If the edit changes the value of its open slots
 * (requiredWorkers x payableAmount), the difference is moved between the
 * buyer and the escrow in the same transaction (key
 * `task-adjust:<id>:<n>`): raising it charges the buyer, lowering it refunds
 * them. A task that was full opens again when the edit adds slots, and an open one closes when no slot is left.
 * A finished task (deleted, or past its deadline) gave its coins back, so it cannot be edited.
 */
export async function updateFundedTask(args: {
  taskId: string;
  buyerId: string;
  data: TaskFormData;
}): Promise<UpdateTaskResult> {
  const { taskId, buyerId, data } = args;
  try {
    return await inLedgerTransaction(async (session): Promise<UpdateTaskResult> => {
      const exists = await Task.exists({ _id: taskId, buyerId }).session(session);
      if (!exists) return { ok: false, reason: "not_found" };
      // Open the escrow (pre-ledger tasks) from the state before this edit.
      await ensureEscrowOpen(taskId, session);

      const task = await Task.findOne({ _id: taskId, buyerId }).session(session);
      if (!task) return { ok: false, reason: "not_found" };
      if (isFinished(task)) return { ok: false, reason: "finished" };

      if (data.payableAmount < task.payableAmount) {
        // A worker who opened it may be working on it for the price they saw. (Work already submitted keeps the
        // price at submit time, and the reject path settles any difference, so submissions need no lock.)
        if (await TaskView.exists({ taskId: task._id }).session(session)) return { ok: false, reason: "reward_locked" };
      }

      const before = openSlotValue(task);
      Object.assign(task, data);
      const delta = openSlotValue(task) - before;
      if (task.status !== "blocked") task.status = task.filledWorkers < task.requiredWorkers ? "open" : "closed";

      if (delta !== 0) {
        const n =
          (await LedgerTransaction.countDocuments({
            type: "task_adjust",
            "meta.taskId": String(task._id),
          }).session(session)) + 1;
        const user = userAccount(buyerId);
        const escrow = escrowAccount(task._id);
        await postTransaction(
          {
            type: "task_adjust",
            idempotencyKey: `task-adjust:${task._id}:${n}`,
            entries:
              delta > 0
                ? [
                    { accountId: user, amount: -delta },
                    { accountId: escrow, amount: delta },
                  ]
                : [
                    { accountId: escrow, amount: delta },
                    { accountId: user, amount: -delta },
                  ],
            meta: { taskId: String(task._id) },
            createdBy: buyerId,
          },
          session,
        );
      }
      await task.save({ session });
      return { ok: true, task };
    });
  } catch (err) {
    if (err instanceof InsufficientCoinsError) {
      return {
        ok: false,
        reason: err.accountId.startsWith("escrow:") ? "escrow_insufficient" : "insufficient_coins",
      };
    }
    throw err;
  }
}

type Session = mongoose.ClientSession;

/**
 * Gives the buyer back the coins for a task's unfilled slots (key `task-refund:<id>`) and marks the escrow
 * released. The refund never exceeds what the escrow holds beyond the rewards owed to pending and held
 * submissions, which stay in escrow until they are decided. Does nothing when already released.
 */
async function refundOpenSlots(task: ITaskDoc, createdBy: string, session: Session): Promise<number> {
  if (task.escrowReleasedAt) return 0;
  const pending = await pendingSubmissionValue(task._id, session);
  const account = await LedgerAccount.findById(escrowAccount(task._id)).session(session);
  const spare = Math.max(0, (account?.balance ?? 0) - pending);
  const refunded = Math.min(openSlotValue(task), spare);
  if (refunded > 0) {
    await postTransaction(
      {
        type: "task_refund",
        idempotencyKey: `task-refund:${task._id}`,
        entries: [
          { accountId: escrowAccount(task._id), amount: -refunded },
          { accountId: userAccount(String(task.buyerId)), amount: refunded },
        ],
        meta: { taskId: String(task._id) },
        createdBy,
      },
      session,
    );
  }
  task.escrowReleasedAt = new Date();
  return refunded;
}

export type DeleteTaskResult =
  | { ok: true; refunded: number }
  | { ok: false; reason: "not_found" };

/**
 * Deletes (archives) an open or blocked task and refunds its open slots from the escrow
 * to the buyer (key `task-refund:<id>`). The refund never exceeds what the
 * escrow holds beyond the rewards owed to pending submissions, which stay in
 * escrow until the buyer approves or rejects them.
 */
export async function deleteFundedTask(args: {
  taskId: string;
  buyerId: string;
}): Promise<DeleteTaskResult> {
  const { taskId, buyerId } = args;
  return inLedgerTransaction(async (session): Promise<DeleteTaskResult> => {
    const mine = { _id: taskId, buyerId, status: { $in: ["open", "blocked"] as ITaskDoc["status"][] } };
    const exists = await Task.exists(mine).session(session);
    if (!exists) return { ok: false, reason: "not_found" };
    await ensureEscrowOpen(taskId, session);

    const task = await Task.findOne(mine).session(session);
    if (!task) return { ok: false, reason: "not_found" };

    const refunded = await refundOpenSlots(task, buyerId, session);
    task.status = "archived";
    await task.save({ session });
    return { ok: true, refunded };
  });
}

export type AdminTaskResult =
  | { ok: true; task: ITaskDoc }
  | { ok: false; reason: "not_found" | "finished" };

/**
 * An admin's decision about a task. The audit entry and the notice to the buyer are written with it.
 * - `blocked` hides the task until an admin opens it again. Its coins stay in escrow; the buyer may still delete it.
 * - `archived` ends it: the coins for its unfilled slots go back to the buyer, as when the buyer deletes it.
 * - `open` brings it back, or closes it when every slot is taken. A task whose coins went back cannot return: a
 *   worker would then do work that nothing pays for.
 */
export async function setTaskStatusAsAdmin(args: {
  taskId: string;
  status: "open" | "blocked" | "archived";
  /** Kept in the audit log, and shown to the buyer when the task is blocked or archived. */
  reason?: string;
  audit: AuditContext;
}): Promise<AdminTaskResult> {
  const { taskId, status, reason = "", audit } = args;
  return inLedgerTransaction(async (session): Promise<AdminTaskResult> => {
    if (!(await Task.exists({ _id: taskId }).session(session))) return { ok: false, reason: "not_found" };
    await ensureEscrowOpen(taskId, session);
    const task = await Task.findById(taskId).session(session);
    if (!task) return { ok: false, reason: "not_found" };
    if (task.escrowReleasedAt) return { ok: false, reason: "finished" };

    const before = task.status;
    const refunded = status === "archived" ? await refundOpenSlots(task, "system", session) : 0;
    task.status = status === "open" && task.filledWorkers >= task.requiredWorkers ? "closed" : status;
    await task.save({ session });
    if (task.status === before) return { ok: true, task };

    await recordAudit(
      audit,
      {
        action: "task.status_change",
        targetType: "task",
        targetId: String(task._id),
        before: { status: before },
        after: { status: task.status, ...(status === "archived" ? { refunded } : {}) },
        ...(reason ? { reason } : {}),
      },
      session,
    );
    // The reason stands in the middle of the notice, so it ends like a sentence.
    const why = /[.!?।]$/.test(reason) ? reason : `${reason}.`;
    const notices: Record<typeof status, Pick<QueuedNotification, "key" | "params" | "message">> = {
      open: { key: "taskRestored", params: { task: task.title }, message: `An admin restored your task "${task.title}".` },
      blocked: {
        key: "taskBlocked",
        params: { task: task.title, reason: why },
        message: `An admin blocked your task "${task.title}", so workers cannot see it. Reason: ${why} You can edit it and write to support, or delete it to get the coins for unfilled slots back.`,
      },
      archived: {
        key: "taskRemoved",
        params: { task: task.title, reason: why, coins: refunded },
        message: `An admin removed your task "${task.title}". Reason: ${why} ${refunded} coins for unfilled slots were returned to your balance.`,
      },
    };
    await queueNotification(
      { toUserId: String(task.buyerId), toEmail: task.buyerEmail, ...notices[status], actionRoute: "/buyer/tasks", type: status === "open" ? "success" : "warning" },
      `task-status:${task._id}:${new mongoose.Types.ObjectId()}`,
      session,
    );
    return { ok: true, task };
  });
}

/** Tasks that can still hold coins for open slots: a full one closes itself, unless a slot was given back. */
const UNFINISHED = {
  $or: [
    { status: { $in: ["open", "blocked"] as ITaskDoc["status"][] } },
    { status: "closed" as const, escrowReleasedAt: { $exists: false }, $expr: { $lt: ["$filledWorkers", "$requiredWorkers"] } },
  ],
};

/**
 * Closes tasks whose deadline (`completionDate`) has passed: no new submissions, the coins for unfilled slots go
 * back to the buyer, and the buyer is told. A blocked task ends the same way: its coins are the buyer's. Pending and
 * held submissions still finish and are paid from the escrow that was kept for them. Safe to run again: a closed task
 * is no longer unfinished, and the refund key is unique.
 * `outOfTime` is asked before each task; the rest wait for the next sweep.
 */
export async function closeExpiredTasks(opts: { now?: Date; limit?: number; outOfTime?: () => boolean } = {}): Promise<{ closed: number; refunded: number }> {
  const now = opts.now ?? new Date();
  const due = await Task.find({ ...UNFINISHED, completionDate: { $lte: now } }).select("_id").limit(opts.limit ?? 100).lean();
  let closed = 0;
  let refundedTotal = 0;
  for (const { _id } of due) {
    if (opts.outOfTime?.()) break;
    const done = await inLedgerTransaction(async (session): Promise<number | null> => {
      const task = await Task.findOne({ _id, ...UNFINISHED, completionDate: { $lte: now } }).session(session);
      if (!task) return null;
      await ensureEscrowOpen(String(task._id), session);
      const refunded = await refundOpenSlots(task, "system", session);
      task.status = "closed";
      await task.save({ session });
      await queueNotification(
        {
          toUserId: String(task.buyerId),
          toEmail: task.buyerEmail,
          message: `Your task "${task.title}" reached its deadline and was closed. ${refunded} coins for unfilled slots were returned to your balance.`,
          key: "taskClosed",
          params: { task: task.title, coins: refunded },
          actionRoute: "/buyer/tasks",
          type: "info",
        },
        `task-closed:${task._id}`,
        session,
      );
      return refunded;
    });
    if (done !== null) {
      closed++;
      refundedTotal += done;
    }
  }
  return { closed, refunded: refundedTotal };
}
