import type { ReadonlyURLSearchParams } from "next/navigation";

/** What the ledger page looks for. It is kept in the address, so that a view can be linked to and the back button works. */
export interface LedgerSearch {
  /** A ledger account, such as `user:<id>`. */
  account: string;
  /** Kinds of movements, separated by commas. */
  type: string;
  /** Days in Dhaka, `YYYY-MM-DD`. */
  from: string;
  to: string;
}

export const searchFrom = (params: ReadonlyURLSearchParams): LedgerSearch => ({
  account: params.get("account") ?? "",
  type: params.get("type") ?? "",
  from: params.get("from") ?? "",
  to: params.get("to") ?? "",
});

export function ledgerHref(search: Partial<LedgerSearch>): string {
  const filled = Object.entries(search).filter(([, value]) => value);
  return filled.length ? `/admin/ledger?${new URLSearchParams(filled)}` : "/admin/ledger";
}
