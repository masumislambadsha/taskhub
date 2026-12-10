import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { hybridSearch } from "@/lib/search/hybrid";
import { getEmbedder } from "@/lib/search/embeddings";
import { ensureTrustLevel } from "@/lib/trust-data";
import { apiError } from "@/lib/api-errors";

/** Search by meaning and by words (hybrid), for a signed-in worker. Hides tasks above the worker's level. */
async function handleGET(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) return apiError("SEARCH_TOO_SHORT", 400);
  await connectDB();
  const level = await ensureTrustLevel(session.user.id);
  const results = await hybridSearch(q, { userId: session.user.id, level });
  return NextResponse.json({ results, embeddingModel: getEmbedder().model });
}

export const GET = withAuthGuard(handleGET);
