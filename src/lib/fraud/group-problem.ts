import type { NextResponse } from "next/server";
import { apiError } from "@/lib/api-errors";
import type { GroupProblem } from "@/lib/fraud/linked-group";

/** Why a group of linked accounts cannot be shown, or cannot be answered. */
export function groupProblem(reason: GroupProblem): NextResponse {
  switch (reason) {
    case "not_found":
      return apiError("NOT_FOUND", 404, { error: "Not found or already reviewed" });
    case "not_account_flag":
      return apiError("FLAG_NOT_A_GROUP", 400);
    case "group_too_large":
      return apiError("GROUP_TOO_LARGE", 409);
    case "group_changed":
      return apiError("GROUP_CHANGED", 409);
    case "includes_actor":
      return apiError("GROUP_INCLUDES_YOU", 409);
  }
}
