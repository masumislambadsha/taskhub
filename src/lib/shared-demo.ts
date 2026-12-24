import type { NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import { isSharedDemoEmail } from "@/lib/demo-accounts";

/** A 403 for the shared demo accounts, otherwise null. For what the next visitor would have to live with. */
export function refuseSharedDemo(email: string | null | undefined, code: "DEMO_ACCOUNT_SHARED" | "DEMO_NO_PERSONAL_DETAILS" = "DEMO_ACCOUNT_SHARED"): NextResponse | null {
  return isSharedDemoEmail(email) ? apiError(code, 403) : null;
}
