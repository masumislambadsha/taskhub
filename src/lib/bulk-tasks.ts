import mongoose from "mongoose";
import { z } from "zod";
import Task from "@/models/Task";
import LedgerTransaction from "@/models/LedgerTransaction";
import { escrowAccount, userAccount } from "@/lib/ledger/accounts";
import { InsufficientCoinsError, UnknownAccountError } from "@/lib/ledger/errors";
import { createEscrowAccount } from "@/lib/ledger/escrow";
import { postTransaction } from "@/lib/ledger/post";
import { inLedgerTransaction } from "@/lib/ledger/run";
import { taskSchema } from "@/lib/validators/task";

export const MAX_BULK_ROWS = 500;

export const CSV_COLUMNS = ["title", "details", "submissionInfo", "payableAmount", "requiredWorkers", "completionDate", "category", "minLevel", "devices"] as const;

export const CSV_TEMPLATE = `${CSV_COLUMNS.join(",")}
"Rate our checkout page","Open the page, add any item to the cart and tell us what you think of the checkout.","Write 3 sentences and paste a screenshot link.",10,25,2030-01-31,Testing,0,mobile|desktop
`;

/** A small CSV reader: quoted fields, doubled quotes, commas and line breaks inside quotes, and a leading byte-order mark. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

export type TaskInput = z.infer<typeof taskSchema>;
export interface RowResult {
  /** The row's line number in the file (the header is line 1). */
  line: number;
  ok: boolean;
  errors: string[];
  task?: TaskInput;
}
export interface BulkPreview {
  rows: RowResult[];
  valid: boolean;
  totalCost: number;
  fileErrors: string[];
}

/** Reads the file and checks every row against the same schema the task form uses. Nothing is saved. */
export function previewBulk(csv: string): BulkPreview {
  const table = parseCsv(csv);
  const fileErrors: string[] = [];
  if (table.length === 0) return { rows: [], valid: false, totalCost: 0, fileErrors: ["The file is empty."] };
  const header = table[0].map((h) => h.trim());
  const missing = ["title", "details", "submissionInfo", "payableAmount", "requiredWorkers", "completionDate"].filter((c) => !header.includes(c));
  if (missing.length) fileErrors.push(`Missing columns: ${missing.join(", ")}.`);
  const unknown = header.filter((h) => h && !(CSV_COLUMNS as readonly string[]).includes(h));
  if (unknown.length) fileErrors.push(`Unknown columns: ${unknown.join(", ")}.`);
  const body = table.slice(1);
  if (body.length === 0) fileErrors.push("The file has a header but no rows.");
  if (body.length > MAX_BULK_ROWS) fileErrors.push(`Too many rows: ${body.length}. The limit is ${MAX_BULK_ROWS}.`);
  if (fileErrors.length) return { rows: [], valid: false, totalCost: 0, fileErrors };

  const rows: RowResult[] = body.map((cells, i) => {
    const get = (name: string) => (cells[header.indexOf(name)] ?? "").trim();
    const errors: string[] = [];
    const candidate: Record<string, unknown> = {
      title: get("title"),
      details: get("details"),
      submissionInfo: get("submissionInfo"),
      payableAmount: get("payableAmount") === "" ? NaN : Number(get("payableAmount")),
      requiredWorkers: get("requiredWorkers") === "" ? NaN : Number(get("requiredWorkers")),
      completionDate: get("completionDate"),
    };
    if (get("category")) candidate.category = get("category");
    if (get("minLevel")) candidate.minLevel = Number(get("minLevel"));
    if (get("devices")) candidate.devices = get("devices").split(/[|;]/).map((d) => d.trim().toLowerCase()).filter(Boolean);
    const parsed = taskSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors.push(`${issue.path.join(".") || "row"}: ${issue.message}`);
    }
    // The date is checked even when other fields fail, so one pass shows every problem in the row.
    const date = new Date(String(candidate.completionDate));
    if (candidate.completionDate && Number.isNaN(date.getTime())) errors.push("completionDate: not a valid date (use YYYY-MM-DD)");
    else if (candidate.completionDate && date.getTime() < Date.now()) errors.push("completionDate: must be in the future");
    return { line: i + 2, ok: errors.length === 0, errors, task: errors.length === 0 && parsed.success ? parsed.data : undefined };
  });
  const valid = rows.every((r) => r.ok);
  const totalCost = rows.reduce((sum, r) => sum + (r.task ? r.task.payableAmount * r.task.requiredWorkers : 0), 0);
  return { rows, valid, totalCost, fileErrors };
}

export type BulkResult =
  | { ok: true; taskIds: string[]; totalCost: number }
  | { ok: false; reason: "invalid"; preview: BulkPreview }
  | { ok: false; reason: "insufficient_coins"; totalCost: number };

/**
 * Posts every task in the file, or none. One ledger transaction takes the
 * whole cost from the buyer and puts each task's share into its own escrow
 * (key `task-fund-bulk:<batchId>`), in the same database transaction that
 * creates the tasks. A bad row or a short balance leaves nothing behind.
 * `batchId` makes a repeated request (a double click) post only once.
 */
export async function createBulkTasks(args: {
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  csv: string;
  batchId: string;
}): Promise<BulkResult> {
  const preview = previewBulk(args.csv);
  if (!preview.valid) return { ok: false, reason: "invalid", preview };
  // A repeated request (a double click) returns the first result and posts nothing.
  const earlier = await LedgerTransaction.findOne({ idempotencyKey: `task-fund-bulk:${args.batchId}` }).lean();
  if (earlier) {
    const escrows = earlier.entries.filter((e) => e.amount > 0).map((e) => e.accountId.replace("escrow:task:", ""));
    return { ok: true, taskIds: escrows, totalCost: -earlier.entries.filter((e) => e.amount < 0).reduce((n, e) => n + e.amount, 0) };
  }
  const tasks = preview.rows.map((r) => r.task!);
  const totalCost = preview.totalCost;
  try {
    const taskIds = await inLedgerTransaction(async (session) => {
      const ids = tasks.map(() => new mongoose.Types.ObjectId());
      await Task.create(
        tasks.map((t, i) => ({ ...t, _id: ids[i], buyerId: args.buyerId, buyerName: args.buyerName, buyerEmail: args.buyerEmail, filledWorkers: 0 })),
        { session, ordered: true },
      );
      for (const id of ids) await createEscrowAccount(id, session);
      await postTransaction(
        {
          type: "task_fund",
          idempotencyKey: `task-fund-bulk:${args.batchId}`,
          entries: [
            { accountId: userAccount(args.buyerId), amount: -totalCost },
            ...ids.map((id, i) => ({ accountId: escrowAccount(id), amount: tasks[i].payableAmount * tasks[i].requiredWorkers })),
          ],
          meta: { note: `bulk:${args.batchId}` },
          createdBy: args.buyerId,
        },
        session,
      );
      return ids.map(String);
    });
    return { ok: true, taskIds, totalCost };
  } catch (err) {
    if (err instanceof InsufficientCoinsError || err instanceof UnknownAccountError) return { ok: false, reason: "insufficient_coins", totalCost };
    throw err;
  }
}
