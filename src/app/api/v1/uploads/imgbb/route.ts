import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import { apiError } from "@/lib/api-errors";
import { rejectOversizedBody } from "@/lib/body-limits";
import { cleanImage } from "@/lib/clean-image";
import { storeImage } from "@/lib/image-host";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";

/**
 * Every picture of the site comes through here: proof of work, task pictures and profile photos. The picture is opened
 * and written again before it is stored, so hidden data (such as where a photo was taken) never becomes public.
 */
async function handlePOST(req: NextRequest) {
  // Before anything reads the body: `formData()` would buffer all of it.
  const tooLarge = rejectOversizedBody(req);
  if (tooLarge) return tooLarge;
  const session = await auth();
  const user = session?.user as { id?: string; role?: string } | undefined;
  if (!user?.id) {
    return apiError("UNAUTHORIZED", 401);
  }
  if (user.role === "demo_admin") {
    return apiError("DEMO_READ_ONLY", 403);
  }

  const limit = await consume("upload", user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

  let image: FormDataEntryValue | null;
  try {
    image = (await req.formData()).get("image");
  } catch {
    return apiError("VALIDATION_FAILED", 400, { error: "Invalid form data" });
  }
  if (!(image instanceof File) || image.size === 0) {
    return apiError("FILE_REQUIRED", 400, { error: "No image" });
  }
  if (image.size > MAX_UPLOAD_BYTES) {
    return apiError("IMAGE_TOO_LARGE", 413);
  }

  const clean = await cleanImage(Buffer.from(await image.arrayBuffer()));
  if (!clean.ok) {
    if (clean.reason === "too_big") return apiError("IMAGE_TOO_LARGE", 413);
    if (clean.reason === "unreadable") return apiError("IMAGE_UNREADABLE", 422);
    return apiError("IMAGE_TYPE_NOT_ALLOWED", 415);
  }

  const url = await storeImage(clean.data, clean.type);
  return url ? NextResponse.json({ url }) : apiError("UPLOAD_FAILED", 502);
}

export const POST = withAuthGuard(handlePOST);
