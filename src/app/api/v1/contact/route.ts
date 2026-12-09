import { NextRequest, NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import Contact from "@/models/Contact";
import { contactSchema } from "@/lib/validators/contact";
import { clientIp, consume, rateLimitedResponse } from "@/lib/ratelimit";
import { apiError } from "@/lib/api-errors";

/** The public contact form. Limited to 5 messages an hour per IP, so it cannot be used to flood the inbox. */
export async function POST(req: NextRequest) {
  const limit = await consume("contact", clientIp(req.headers));
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiError("VALIDATION_FAILED", 400, { error: "Invalid request body" });
  }

  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.flatten() },
      { status: 400 },
    );
  }

  await connectDB();
  await Contact.create(parsed.data);

  return NextResponse.json(
    { success: true, message: "Message received" },
    { status: 201 },
  );
}