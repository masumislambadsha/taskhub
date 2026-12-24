import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { refuseDemoAdmin } from "@/lib/roles";
import { refuseSharedDemo } from "@/lib/shared-demo";
import User from "@/models/User";
import Task from "@/models/Task";
import Submission from "@/models/Submission";
import { apiError } from "@/lib/api-errors";
import { z } from "zod";
import { httpUrl } from "@/lib/validators/http-url";

const profileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  image: httpUrl().optional().or(z.literal("")),
  about: z.string().max(2000).optional(),
});

async function handleGET() {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);

  await connectDB();
  const [user, tasksPosted, workersHired] = await Promise.all([
    User.findById(session.user.id).select("about").lean(),
    Task.countDocuments({ buyerId: session.user.id }),
    Submission.countDocuments({ taskBuyerId: session.user.id, status: "approved" }),
  ]);

  return NextResponse.json({
    about: (user as { about?: string })?.about ?? "",
    tasksPosted,
    workersHired,
  });
}

async function handlePATCH(req: NextRequest) {
  const session = await auth();
  if (!session)
    return apiError("UNAUTHORIZED", 401);

  // The name and photo of a demo account are public (task lists, leaderboard), and the next visitor gets them too.
  const refused = refuseDemoAdmin(session) ?? refuseSharedDemo(session.user.email);
  if (refused) return refused;

  const raw = await req.json().catch(() => null);
  // Only text of a sensible size; `image` is shown to other users as a picture, so it must be an http(s) URL.
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) {
    return typeof (raw as { name?: unknown } | null)?.name === "string" && !(raw as { name: string }).name.trim()
      ? apiError("NAME_REQUIRED", 400)
      : apiError("VALIDATION_FAILED", 400);
  }
  const { name, image, about } = parsed.data;

  await connectDB();
  await User.findByIdAndUpdate(session.user.id, {
    ...(name && { name: name.trim() }),
    ...(image && { photoUrl: image }),
    ...(about !== undefined && { about: about.trim() }),
  });

  return NextResponse.json({ ok: true });
}

export const GET = withAuthGuard(handleGET);
export const PATCH = withAuthGuard(handlePATCH);
