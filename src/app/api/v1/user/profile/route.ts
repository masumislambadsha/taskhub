import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { refuseDemoAdmin } from "@/lib/roles";
import User from "@/models/User";
import Task from "@/models/Task";
import Submission from "@/models/Submission";
import { apiError } from "@/lib/api-errors";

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

  const refused = refuseDemoAdmin(session);
  if (refused) return refused;

  const { name, image, about } = await req.json();
  if (!name?.trim())
    return apiError("NAME_REQUIRED", 400);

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
