import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { COMMAND_MAX_CHARS, planNavigation } from "@/lib/navigator/plan";
import { navRoleOf } from "@/lib/navigator/registry";
import { allowanceOf, clientIp, rateLimitedResponse } from "@/lib/ratelimit";
import { withRequestLogging } from "@/lib/with-request-logging";

const bodySchema = z.object({ text: z.string().trim().min(2).max(COMMAND_MAX_CHARS), currentRoute: z.string().max(200).default("/") });

/**
 * "Take me to...": returns validated navigation steps for the browser to run. It never changes data; every
 * step was checked against the registry and the caller's role on the server. Public pages work signed out.
 */
export const POST = withRequestLogging("/api/v1/navigator", async function POST(req: NextRequest) {
  const session = await auth();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "VALIDATION_FAILED" }, { status: 400 });
  await connectDB();
  // Signed-out visitors are limited per IP (the address the proxy saw, never a header the client can set) so the box cannot be used to spend the AI budget anonymously.
  const userId = session ? allowanceOf(session.user, req.headers) : `anon:${clientIp(req.headers)}`;
  const out = await planNavigation({ userId, role: navRoleOf(session?.user?.role), text: parsed.data.text, currentRoute: parsed.data.currentRoute });
  if (out.status === "rate_limited") return rateLimitedResponse(out.retryAfterSeconds);
  // No model and no keyword match: still a normal answer, with nothing to suggest.
  if (out.status === "unavailable") return NextResponse.json({ status: "suggest", say: null, routes: [] });
  return NextResponse.json(out);
});
