import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";
import { logger } from "@/lib/logger";
import { apiError } from "@/lib/api-errors";
import { rejectOversizedBody } from "@/lib/body-limits";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** The image type the first bytes of the file show, or `null` if not an image we accept. */
function sniffImageType(b: Uint8Array): string | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  )
    return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38)
    return "image/gif";
  if (
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  )
    return "image/webp";
  return null;
}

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

  const apiKey = process.env.IMGBB_API_KEY;
  if (!apiKey) {
    logger.error("IMGBB_API_KEY is not set");
    return apiError("UPLOAD_FAILED", 500);
  }

  let image: FormDataEntryValue | null;
  try {
    image = (await req.formData()).get("image");
  } catch {
    return apiError("VALIDATION_FAILED", 400, { error: "Invalid form data" });
  }
  if (!(image instanceof File)) {
    return apiError("FILE_REQUIRED", 400, { error: "No image" });
  }
  if (image.size === 0 || image.size > MAX_IMAGE_BYTES) {
    return apiError("IMAGE_TOO_LARGE", 413);
  }
  const bytes = new Uint8Array(await image.slice(0, 12).arrayBuffer());
  if (!sniffImageType(bytes)) {
    return apiError("IMAGE_TYPE_NOT_ALLOWED", 415);
  }

  // The key goes in the request body, not the URL, so it never shows up in logs.
  const body = new FormData();
  body.append("key", apiKey);
  body.append("image", image);

  let res: Response;
  try {
    res = await fetch("https://api.imgbb.com/1/upload", {
      method: "POST",
      body,
    });
  } catch (err) {
    logger.error({ err }, "imgbb upload request failed");
    return apiError("UPLOAD_FAILED", 502);
  }
  if (!res.ok) {
    return apiError("UPLOAD_FAILED", 502);
  }

  const data = await res.json().catch(() => null);
  const url = data?.data?.url;
  if (typeof url !== "string") {
    return apiError("UPLOAD_FAILED", 502);
  }
  return NextResponse.json({ url });
}

export const POST = withAuthGuard(handlePOST);
