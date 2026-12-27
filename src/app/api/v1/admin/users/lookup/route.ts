import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { apiError } from "@/lib/api-errors";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { withRequestLogging } from "@/lib/with-request-logging";

const lookupSchema = z.object({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()) });

/**
 * The user behind an email address. A POST, so that the address does not end up in a URL and with it in logs and in the
 * browser's history. Who has an account under an address is personal data, so the demo admin is refused.
 */
export const POST = withRequestLogging("/api/v1/admin/users/lookup", async function POST(req: NextRequest) {
  const guard = await requireAdmin(await auth(), "write");
  if (!guard.ok) return guard.response;

  const parsed = lookupSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("VALIDATION_FAILED", 400);
  await connectDB();
  const user = await User.findOne({ email: parsed.data.email }).select("name").lean();
  return user ? NextResponse.json({ id: String(user._id), name: user.name }) : apiError("NOT_FOUND", 404);
});
