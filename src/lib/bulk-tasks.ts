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
import { dhakaDateKey } from "@/lib/dhaka-day";
import { latinDigits } from "@/lib/digits";

export const MAX_BULK_ROWS = 500;

export const CSV_COLUMNS = ["title", "details", "submissionInfo", "payableAmount", "requiredWorkers", "completionDate", "category", "minLevel", "devices"] as const;

/** The example file to download. Its deadline is two weeks away, so the file can be sent as it is. */
export const csvTemplate = () => `${CSV_COLUMNS.join(",")}
"Rate our checkout page","Open the page, add any item to the cart and tell us what you think of the checkout.","Write 3 sentences and paste a screenshot link.",10,25,${dhakaDateKey(new Date(Date.now() + 14 * 86_400_000))},App Testing,0,mobile|desktop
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
/** What is wrong with the file as a whole. The upload page writes its own sentence for each, in the chosen language. */
export type FileProblem =
  | { code: "empty" | "noRows" }
  | { code: "missingColumns" | "unknownColumns"; columns: string[] }
  | { code: "tooManyRows"; rows: number };

export interface BulkPreview {
  rows: RowResult[];
  valid: boolean;
  totalCost: number;
  /** `fileProblems` as English sentences. */
  fileErrors: string[];
  fileProblems: FileProblem[];
}

function fileSentence(p: FileProblem): string {
  switch (p.code) {
    case "empty":
      return "The file is empty.";
    case "noRows":
      return "The file has a header but no rows.";
    case "missingColumns":
      return `Missing columns: ${p.columns.join(", ")}.`;
    case "unknownColumns":
      return `Unknown columns: ${p.columns.join(", ")}.`;
    case "tooManyRows":
      return `Too many rows: ${p.rows}. The limit is ${MAX_BULK_ROWS}.`;
  }
}

const refused = (fileProblems: FileProblem[]): BulkPreview => ({ rows: [], valid: false, totalCost: 0, fileErrors: fileProblems.map(fileSentence), fileProblems });

/** Reads the file and checks every row against the same schema the task form uses. Nothing is saved. */
export function previewBulk(csv: string): BulkPreview {
  const table = parseCsv(csv);
  if (table.length === 0) return refused([{ code: "empty" }]);
  const problems: FileProblem[] = [];
  const header = table[0].map((h) => h.trim());
  const missing = ["title", "details", "submissionInfo", "payableAmount", "requiredWorkers", "completionDate"].filter((c) => !header.includes(c));
  if (missing.length) problems.push({ code: "missingColumns", columns: missing });
  const unknown = header.filter((h) => h && !(CSV_COLUMNS as readonly string[]).includes(h));
  if (unknown.length) problems.push({ code: "unknownColumns", columns: unknown });
  const body = table.slice(1);
  if (body.length === 0) problems.push({ code: "noRows" });
  if (body.length > MAX_BULK_ROWS) problems.push({ code: "tooManyRows", rows: body.length });
  if (problems.length) return refused(problems);

  const rows: RowResult[] = body.map((cells, i) => {
    const get = (name: string) => (cells[header.indexOf(name)] ?? "").trim();
    // A sheet filled in on a Bangla keyboard has ১২৩ in it.
    const digits = (name: string) => latinDigits(get(name));
    const number = (name: string) => (digits(name) === "" ? NaN : Number(digits(name)));
    const errors: string[] = [];
    const candidate: Record<string, unknown> = {
      title: get("title"),
      details: get("details"),
      submissionInfo: get("submissionInfo"),
      payableAmount: number("payableAmount"),
      requiredWorkers: number("requiredWorkers"),
      completionDate: digits("completionDate"),
    };
    if (get("category")) candidate.category = get("category");
    if (get("minLevel")) candidate.minLevel = number("minLevel");
    if (get("devices")) candidate.devices = get("devices").split(/[|;]/).map((d) => d.trim().toLowerCase()).filter(Boolean);
    const parsed = taskSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) errors.push(`${issue.path.join(".") || "row"}: ${issue.message}`);
    }
    return { line: i + 2, ok: errors.length === 0, errors, task: errors.length === 0 && parsed.success ? parsed.data : undefined };
  });
  const valid = rows.every((r) => r.ok);
  const totalCost = rows.reduce((sum, r) => sum + (r.task ? r.task.payableAmount * r.task.requiredWorkers : 0), 0);
  return { rows, valid, totalCost, fileErrors: [], fileProblems: [] };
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
