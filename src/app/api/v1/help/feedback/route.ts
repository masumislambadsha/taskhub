import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import HelpFeedback from "@/models/HelpFeedback";

const body = z.object({ question: z.string().trim().min(1).max(600), answer: z.string().trim().min(1).max(4000), helpful: z.boolean() });

/** Thumbs up or down on one answer. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid feedback" }, { status: 400 });
  await connectDB();
  await HelpFeedback.create({ userId: session.user.id, ...parsed.data });
  return NextResponse.json({ ok: true });
}
