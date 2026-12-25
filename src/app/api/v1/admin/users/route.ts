import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin-guard";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import MfaCredential from "@/models/MfaCredential";
import { maskEmailFields, shouldMaskEmails } from "@/lib/privacy";

async function handleGET(req: NextRequest) {
  const session = await auth();
  const guard = await requireAdmin(session, "read");
  if (!guard.ok) return guard.response;

  await connectDB();
  const { searchParams } = new URL(req.url);
  const page = parseInt(searchParams.get("page") ?? "1");
  const limit = 15;
  const role = searchParams.get("role");
  const status = searchParams.get("status");

  const query: Record<string, unknown> = {};
  if (role) query.role = role;
  if (status) query.status = status;
  // Part of a name or an email address, taken as plain text. Who sees masked addresses searches names only:
  // otherwise the matches would spell out the hidden part.
  const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q) {
    const match = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    query.$or = shouldMaskEmails(guard.viewer) ? [{ name: match }] : [{ name: match }, { email: match }];
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .sort("-createdAt")
      .skip((page - 1) * limit)
      .limit(limit)
      .select("-passwordHash")
      .lean(),
    User.countDocuments(query),
  ]);

  // Which admins and workers have a second factor on file (set up or half set up), so the page can offer "Reset two-factor" only for them.
  const hasSecond = (role: string) => role === "admin" || role === "worker";
  const ids = users.filter((u) => hasSecond(u.role)).map((u) => String(u._id));
  const withMfa = new Set(
    ids.length ? (await MfaCredential.find({ userId: { $in: ids } }, { userId: 1 }).lean()).map((c) => c.userId) : [],
  );
  const rows = users.map((u) => (hasSecond(u.role) ? { ...u, mfaSetUp: withMfa.has(String(u._id)) } : u));

  return NextResponse.json({
    users: maskEmailFields(rows, ["email"], guard.viewer),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}

export const GET = withAuthGuard(handleGET);
