import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { createApiKey } from "@/lib/api-keys";
import { refuseDemoAdmin } from "@/lib/roles";
import ApiKey from "@/models/ApiKey";
import { apiError } from "@/lib/api-errors";

/** Your API keys (never the key itself, only its start and what it may do). */
async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  const keys = await ApiKey.find({ userId: session.user.id }).sort({ createdAt: -1 }).select("name prefix scopes lastUsedAt revokedAt createdAt").lean();
  return NextResponse.json({ keys });
}

/** Makes a key. The full key is in this answer and nowhere else: only its hash is stored, so a lost key is replaced, not recovered. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  const refused = refuseDemoAdmin(session);
  if (refused) return refused;
  const body = await req.json().catch(() => null);
  if (typeof body?.name !== "string" || !Array.isArray(body?.scopes)) return apiError("VALIDATION_FAILED", 400, { error: "Send a name and a list of scopes" });
  await connectDB();
  const res = await createApiKey(session.user.id, body.name, body.scopes.filter((s: unknown): s is string => typeof s === "string"));
  if (!res.ok) {
    const message = { too_many_keys: "You already have 5 active keys. Revoke one first.", bad_scopes: "Choose at least one valid scope.", bad_name: "Give the key a name of up to 60 characters." }[res.reason];
    return NextResponse.json({ error: message }, { status: res.reason === "too_many_keys" ? 409 : 400 });
  }
  return NextResponse.json({ id: res.id, key: res.key, prefix: res.prefix, scopes: res.scopes, note: "Copy the key now. It is not shown again." }, { status: 201, headers: { "cache-control": "no-store" } });
}

export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);
