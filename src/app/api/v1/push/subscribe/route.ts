import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { refuseDemoAdmin } from "@/lib/roles";
import PushSubscription from "@/models/PushSubscription";
import { MAX_DEVICES_PER_USER, subscriptionSchema } from "@/lib/web-push";
import { apiError } from "@/lib/api-errors";

/** Saves this device's push subscription. The same device again just updates it. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const refused = refuseDemoAdmin(session);
  if (refused) return refused;
  const parsed = subscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_SUBSCRIPTION" }, { status: 400 });
  await connectDB();
  const userId = session.user.id;
  const existing = await PushSubscription.exists({ endpoint: parsed.data.endpoint });
  if (!existing && (await PushSubscription.countDocuments({ userId })) >= MAX_DEVICES_PER_USER) {
    return NextResponse.json({ error: "TOO_MANY_DEVICES" }, { status: 400 });
  }
  // Re-subscribing moves the endpoint to whoever is signed in on this device now.
  await PushSubscription.updateOne(
    { endpoint: parsed.data.endpoint },
    { $set: { userId, keys: parsed.data.keys, userAgent: (req.headers.get("user-agent") ?? "").slice(0, 300) }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true },
  );
  return NextResponse.json({ ok: true });
}

/** Removes this device's subscription (only your own). */
async function handleDELETE(req: NextRequest) {
  const session = await auth();
  if (!session) return apiError("UNAUTHORIZED", 401);
  const parsed = z.object({ endpoint: z.string().max(1000) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_SUBSCRIPTION" }, { status: 400 });
  await connectDB();
  await PushSubscription.deleteOne({ endpoint: parsed.data.endpoint, userId: session.user.id });
  return NextResponse.json({ ok: true });
}

export const POST = withAuthGuard(handlePOST);
export const DELETE = withAuthGuard(handleDELETE);
