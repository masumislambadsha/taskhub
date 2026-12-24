import { withAuthGuard } from "@/lib/auth-unavailable";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { hybridSearch, searchMode } from "@/lib/search/hybrid";
import { getEmbedder } from "@/lib/search/embeddings";
import { deviceFromUserAgent } from "@/lib/device-type";
import { ensureTrustLevel } from "@/lib/trust-data";
import { apiError } from "@/lib/api-errors";
import { consume, rateLimitedResponse } from "@/lib/ratelimit";

/**
 * Smart search for a signed-in worker. With a real embeddings model: meaning and words together (hybrid, the query's
 * embedding cached 24 hours in Redis). Without one (the default local setup): plain keyword search, and `mode` says
 * `keywords`. Hides tasks above the worker's level and tasks for another device.
 */
async function handleGET(req: NextRequest) {
  const session = await auth();
  if (!session || session.user.role !== "worker") return apiError("UNAUTHORIZED", 401);
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
  if (q.length < 2) return apiError("SEARCH_TOO_SHORT", 400);
  // Each new query is a paid embeddings call with a real model; the cache only helps repeats.
  const limit = await consume("search", session.user.id);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterSeconds);
  await connectDB();
  const level = await ensureTrustLevel(session.user.id);
  const embedder = getEmbedder();
  const mode = searchMode(embedder);
  const results = await hybridSearch(q, { userId: session.user.id, level, device: deviceFromUserAgent(req.headers.get("user-agent")) }, { embedder, keywordOnly: mode === "keywords" });
  return NextResponse.json({ results, embeddingModel: embedder.model, mode });
}

export const GET = withAuthGuard(handleGET);
