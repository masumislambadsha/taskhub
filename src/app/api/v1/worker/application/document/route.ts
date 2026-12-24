import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { rejectOversizedBody } from "@/lib/body-limits";
import { uploadDocument } from "@/lib/worker-verification";
import { apiError } from "@/lib/api-errors";
import { refuseSharedDemo } from "@/lib/shared-demo";

/** Uploads the ID document (image or PDF) or the selfie (image) into private storage. `?kind=id|selfie`, multipart field `file`. */
async function handlePOST(req: NextRequest) {
  // Before anything reads the body: `formData()` would buffer all of it.
  const tooLarge = rejectOversizedBody(req);
  if (tooLarge) return tooLarge;
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  // The next visitor of a shared demo account would see what was typed, and an ID photo has no place there at all.
  const shared = refuseSharedDemo(session.user.email, "DEMO_NO_PERSONAL_DETAILS");
  if (shared) return shared;
  const kind = new URL(req.url).searchParams.get("kind");
  if (kind !== "id" && kind !== "selfie") return apiError("VALIDATION_FAILED", 400, { error: "kind must be id or selfie" });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return apiError("FILE_REQUIRED", 400);
  await connectDB();
  const res = await uploadDocument(session.user.id, kind, Buffer.from(await file.arrayBuffer()));
  if (res.ok) return NextResponse.json({ ok: true });
  const [status, error] = {
    not_editable: [409, "Your application cannot be edited right now."],
    too_large: [413, "The file is larger than 5 MB."],
    bad_type: [400, "Upload a JPG, PNG or WebP image (a PDF is also fine for the ID document)."],
  }[res.reason] as [number, string];
  return NextResponse.json({ error }, { status });
}

export const POST = withAuthGuard(handlePOST);
