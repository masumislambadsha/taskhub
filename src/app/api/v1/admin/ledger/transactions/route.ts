import { NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import { dayStart, deadlineEnd } from "@/lib/dhaka-day";
import { parseAccount } from "@/lib/ledger/accounts";
import { searchJournal } from "@/lib/ledger/books";
import { InvalidCursorError } from "@/lib/ledger/history";
import { namesOf } from "@/lib/ledger/names";
import { maskEmailFields, shouldMaskEmails } from "@/lib/privacy";
import { LEDGER_TX_TYPES, type LedgerTxType } from "@/models/LedgerTransaction";
import User from "@/models/User";
import { withRequestLogging } from "@/lib/with-request-logging";

const isType = (v: string): v is LedgerTxType => (LEDGER_TX_TYPES as readonly string[]).includes(v);
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(dayStart(v).getTime());

/**
 * The journal, newest first, 25 a page. Query: `account` (`user:<id>`, `escrow:task:<id>` or `system:promotions` and the
 * like); `type` (one or more, separated by commas); `from` and `to` (days in Dhaka); `cursor`. For a user's account the
 * answer also carries that user.
 */
export const GET = withRequestLogging("/api/v1/admin/ledger/transactions", async function GET(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "read");
  if (!guard.ok) return guard.response;

  const params = new URL(req.url).searchParams;
  const accountId = params.get("account") ?? "";
  const types = (params.get("type") ?? "").split(",").filter(Boolean);
  const from = params.get("from");
  const to = params.get("to");
  const account = accountId ? parseAccount(accountId) : null;
  if ((accountId && !account) || !types.every(isType) || [from, to].some((d) => d && !isDay(d))) return apiError("VALIDATION_FAILED", 400);

  await connectDB();
  try {
    const [page, user] = await Promise.all([
      searchJournal({
        accountId: accountId || undefined,
        types: types.filter(isType),
        from: from ? dayStart(from) : undefined,
        to: to ? new Date(deadlineEnd(to)) : undefined,
        cursor: params.get("cursor"),
      }),
      account?.kind === "user" ? User.findById(account.userId).select("name email role status coins").lean() : null,
    ]);
    // An admin's remark about somebody is not for the public demo.
    const items = shouldMaskEmails(guard.viewer) ? page.items.map((item) => ({ ...item, note: undefined })) : page.items;
    return NextResponse.json({
      items,
      nextCursor: page.nextCursor,
      account: accountId ? { id: accountId, name: user?.name ?? (await namesOf([accountId])).get(accountId) ?? null } : null,
      user: user && maskEmailFields([user], ["email"], guard.viewer)[0],
    });
  } catch (err) {
    if (err instanceof InvalidCursorError) return apiError("VALIDATION_FAILED", 400);
    throw err;
  }
});
