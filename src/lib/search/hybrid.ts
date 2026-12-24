import { Types } from "mongoose";
import type { DeviceType } from "@/lib/device-type";
import { doableTasks } from "@/lib/targeting";
import Submission from "@/models/Submission";
import Task from "@/models/Task";
import User from "@/models/User";
import { getEmbedder, HASH_MODEL, tokens, type Embedder } from "./embeddings";
import { embedQuery } from "./query-cache";
import { meanVector, reciprocalRankFusion, vectorSearch, type VectorFilter } from "./vector";

const PROFILE_WINDOW_DAYS = 60;

export interface Searcher {
  userId: string;
  level: number;
  /** The device they are using now; left out, tasks for every device are found. */
  device?: DeviceType;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Keyword search on title and category for the query's words, newest first. Exact names and spellings. */
async function keywordSearch(query: string, filter: VectorFilter, limit: number): Promise<string[]> {
  const words = tokens(query).slice(0, 8);
  if (words.length === 0) return [];
  const or = words.flatMap((w) => [{ title: { $regex: escapeRegex(w), $options: "i" } }, { category: { $regex: escapeRegex(w), $options: "i" } }]);
  const q: Record<string, unknown> = { status: "open", $and: [...doableTasks(filter.maxMinLevel, filter.device), { $or: or }] };
  if (filter.excludeBuyerId) q.buyerId = { $ne: new Types.ObjectId(filter.excludeBuyerId) };
  const rows = await Task.find(q).sort({ createdAt: -1 }).limit(limit).select("_id").lean();
  return rows.map((r) => String(r._id));
}

/**
 * Smart search is only "smart" with a real embeddings model. With the local hashing embedder (no key; it matches shared
 * words only) the search is plain keyword search, and says so, instead of presenting word overlap as meaning.
 */
export function searchMode(embedder: Embedder = getEmbedder()): "semantic" | "keywords" {
  return embedder.model === HASH_MODEL ? "keywords" : "semantic";
}

/**
 * Hybrid search: keyword results and vector results merged by reciprocal rank
 * fusion. Keywords catch exact names; vectors catch meaning (with a real embedding
 * model; the local hashing one only catches shared words).
 */
export async function hybridSearch(query: string, who: Searcher, opts: { limit?: number; embedder?: Embedder; keywordOnly?: boolean } = {}) {
  const limit = opts.limit ?? 20;
  const embedder = opts.embedder ?? getEmbedder();
  const filter: VectorFilter = { maxMinLevel: who.level, device: who.device, excludeBuyerId: who.userId };
  const [keyword, vector] = await Promise.all([
    keywordSearch(query, filter, limit * 2),
    opts.keywordOnly ? Promise.resolve([]) : embedQuery(embedder, query).then((v) => vectorSearch(v, embedder.model, filter, limit * 2)),
  ]);
  const fused = reciprocalRankFusion([keyword, vector.map((v) => v.id)]).slice(0, limit);
  const tasks = await Task.find({ _id: { $in: fused.map((f) => f.id) } })
    .select("title category payableAmount requiredWorkers filledWorkers completionDate imageUrl minLevel createdAt")
    .lean();
  const byId = new Map(tasks.map((t) => [String(t._id), t]));
  return fused.flatMap((f) => (byId.has(f.id) ? [{ ...byId.get(f.id)!, score: f.score }] : []));
}

/** The worker's taste: the mean vector of tasks they had approved in the last 60 days, stored on the user. */
export async function computeProfileVector(userId: string, embedder: Embedder = getEmbedder(), now = new Date()): Promise<number[] | null> {
  const since = new Date(now.getTime() - PROFILE_WINDOW_DAYS * 86400000);
  const approved = await Submission.find({ workerId: userId, status: "approved", decidedAt: { $gte: since } }).distinct("taskId");
  const tasks = await Task.find({ _id: { $in: approved }, embeddingModel: embedder.model }).select("embedding").lean();
  const profile = meanVector(tasks.flatMap((t) => (t.embedding?.length ? [t.embedding] : [])));
  if (!profile) {
    await User.updateOne({ _id: userId }, { $unset: { recoProfile: "" } });
    return null;
  }
  await User.updateOne({ _id: userId }, { $set: { recoProfile: { vector: profile, model: embedder.model, computedAt: now } } });
  return profile;
}

/** Nightly: refresh profile vectors for workers who had approvals in the last day. Returns how many. `outOfTime` ends it early. */
export async function refreshProfiles(limit = 200, embedder: Embedder = getEmbedder(), now = new Date(), outOfTime?: () => boolean): Promise<number> {
  const recent = await Submission.find({ status: "approved", decidedAt: { $gte: new Date(now.getTime() - 86400000) } }).distinct("workerId");
  const ids = recent.slice(0, limit);
  let done = 0;
  for (const id of ids) {
    if (outOfTime?.()) break;
    await computeProfileVector(String(id), embedder, now);
    done++;
  }
  return done;
}

/**
 * "Recommended for you": tasks nearest the worker's profile, that they can do (level, device),
 * have not submitted to, and did not post. Re-ranked by similarity, freshness and reward.
 * With no history (cold start) it falls back to the newest open tasks.
 */
export async function recommend(who: Searcher, opts: { limit?: number; embedder?: Embedder; now?: Date } = {}) {
  const limit = opts.limit ?? 10;
  const embedder = opts.embedder ?? getEmbedder();
  const now = opts.now ?? new Date();
  const user = await User.findById(who.userId).select("recoProfile").lean();
  const submitted = (await Submission.find({ workerId: who.userId }).distinct("taskId")).map(String);
  const filter: VectorFilter = { maxMinLevel: who.level, device: who.device, excludeBuyerId: who.userId, excludeTaskIds: submitted };
  const fields = "title category payableAmount requiredWorkers filledWorkers completionDate imageUrl minLevel createdAt";

  const profile = user?.recoProfile;
  if (!profile || profile.model !== embedder.model || !profile.vector?.length) {
    const newest = await Task.find({
      status: "open",
      $and: doableTasks(who.level, who.device),
      buyerId: { $ne: new Types.ObjectId(who.userId) },
      _id: { $nin: submitted.map((id) => new Types.ObjectId(id)) },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select(fields)
      .lean();
    return { source: "newest" as const, tasks: newest.map((t) => ({ ...t, score: 0 })) };
  }

  const near = await vectorSearch(profile.vector, embedder.model, filter, limit * 3);
  const tasks = await Task.find({ _id: { $in: near.map((n) => n.id) } }).select(fields).lean();
  const byId = new Map(tasks.map((t) => [String(t._id), t]));
  const maxReward = Math.max(1, ...tasks.map((t) => t.payableAmount));
  const ranked = near
    .flatMap((n) => {
      const t = byId.get(n.id);
      if (!t) return [];
      const ageDays = (now.getTime() - t.createdAt.getTime()) / 86400000;
      const freshness = Math.exp(-ageDays / 14);
      // Similarity matters most; freshness and reward nudge.
      const score = 0.7 * n.score + 0.2 * freshness + 0.1 * (t.payableAmount / maxReward);
      return [{ ...t, score }];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
  return { source: "profile" as const, tasks: ranked };
}

/**
 * Offline check: for each worker, hide their last `holdOut` approved tasks, build the
 * profile from the rest, and count how many hidden tasks appear in the top `k`
 * recommendations. Returns the hit rate at k (hits / hidden tasks), or null with no data.
 */
export function hitRateAtK(cases: Array<{ hidden: string[]; recommended: string[] }>, k = 10): number | null {
  let hits = 0;
  let total = 0;
  for (const c of cases) {
    const top = new Set(c.recommended.slice(0, k));
    for (const id of c.hidden) {
      total++;
      if (top.has(id)) hits++;
    }
  }
  return total === 0 ? null : hits / total;
}
