import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import TaskTemplate from "@/models/TaskTemplate";
import { PLATFORM_TEMPLATES, saveTemplateSchema } from "@/lib/task-templates";

const MAX_TEMPLATES = 50;

/** The platform's templates, then the buyer's own. */
async function handleGET() {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  await connectDB();
  const own = await TaskTemplate.find({ ownerId: session.user.id }).sort({ createdAt: -1 }).limit(MAX_TEMPLATES).lean();
  return NextResponse.json({
    platform: PLATFORM_TEMPLATES,
    own: own.map((t) => ({ id: String(t._id), name: t.name, data: t.data })),
  });
}

/** Save a task's fields as a template. */
async function handlePOST(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "buyer") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = saveTemplateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "VALIDATION_FAILED", details: parsed.error.flatten() }, { status: 400 });
  await connectDB();
  if ((await TaskTemplate.countDocuments({ ownerId: session.user.id })) >= MAX_TEMPLATES) {
    return NextResponse.json({ error: "VALIDATION_FAILED", message: `You can keep ${MAX_TEMPLATES} templates.` }, { status: 400 });
  }
  const t = await TaskTemplate.create({ ownerId: session.user.id, name: parsed.data.name, data: parsed.data.data });
  return NextResponse.json({ id: String(t._id), name: t.name, data: t.data }, { status: 201 });
}

export const GET = withAuthGuard(handleGET);
export const POST = withAuthGuard(handlePOST);
