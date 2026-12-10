import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { createEndpoint } from "@/lib/webhooks";
import WebhookEndpoint from "@/models/WebhookEndpoint";
import { apiError } from "@/lib/api-errors";

async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  await connectDB();
  return NextResponse.json({ endpoints: await WebhookEndpoint.find({ userId: session.user.id }).sort({ createdAt: -1 }).select("url events active createdAt").lean() });
}

/** Registers an endpoint. The signing secret is in this answer only. The URL must be public https (no localhost or private addresses). */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return apiError("UNAUTHORIZED", 401);
  const body = await req.json().catch(() => null);
  if (typeof body?.url !== "string" || !Array.isArray(body?.events)) return apiError("VALIDATION_FAILED", 400, { error: "Send a url and a list of events" });
  await connectDB();
  const res = await createEndpoint(session.user.id, body.url, body.events.filter((e: unknown): e is string => typeof e === "string"));
  if (!res.ok) {
    const error = res.reason === "bad_url" ? (res.message ?? "That URL is not allowed.") : res.reason === "bad_events" ? "Choose at least one valid event." : "You already have 5 endpoints.";
    return NextResponse.json({ error }, { status: res.reason === "too_many" ? 409 : 400 });
  }
  return NextResponse.json({ id: res.id, secret: res.secret, note: "Copy the signing secret now. It is not shown again." }, { status: 201, headers: { "cache-control": "no-store" } });
}

export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);
