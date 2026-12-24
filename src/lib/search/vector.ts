import { Types } from "mongoose";
import type { DeviceType } from "@/lib/device-type";
import { doableTasks } from "@/lib/targeting";
import Task from "@/models/Task";
import { getEmbedder, normalize, taskText, type Embedder } from "./embeddings";

export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}

/** The mean of several vectors, normalized (the worker's taste profile). */
export function meanVector(vectors: number[][]): number[] | null {
  if (vectors.length === 0) return null;
  const sum = new Array<number>(vectors[0].length).fill(0);
  for (const v of vectors) for (let i = 0; i < sum.length; i++) sum[i] += v[i];
  return normalize(sum.map((x) => x / vectors.length));
}

/** Reciprocal rank fusion: each list gives a result 1 / (k + rank); the scores add up. */
export function reciprocalRankFusion(lists: string[][], k = 60): Array<{ id: string; score: number }> {
  const score = new Map<string, number>();
  for (const list of lists) list.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (k + i + 1)));
  return [...score.entries()].map(([id, s]) => ({ id, score: s })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export interface VectorFilter {
  /** The most a worker's level allows: tasks with minLevel above this are hidden. */
  maxMinLevel: number;
  /** The device in the worker's hands: tasks made for another one are hidden. */
  device?: DeviceType;
  excludeTaskIds?: string[];
  excludeBuyerId?: string;
  category?: string;
}

const BRUTE_FORCE_LIMIT = 5000;

/**
 * Nearest open tasks to a vector. With ATLAS_VECTOR_SEARCH=1 it runs `$vectorSearch`
 * against the `task_embedding` index (see docs/vector-search.md). Without Atlas
 * it computes exact cosine similarity over the newest open tasks in the app, which
 * is the same ranking for up to 5,000 tasks and is what tests and local development use.
 */
export async function vectorSearch(
  queryVector: number[],
  model: string,
  filter: VectorFilter,
  limit = 20,
): Promise<Array<{ id: string; score: number }>> {
  const doable = doableTasks(filter.maxMinLevel, filter.device);
  const base: Record<string, unknown> = { status: "open", embeddingModel: model, $and: doable };
  if (filter.category) base.category = filter.category;

  if (process.env.ATLAS_VECTOR_SEARCH === "1") {
    const rows = await Task.aggregate<{ _id: Types.ObjectId; score: number; buyerId: Types.ObjectId }>([
      {
        $vectorSearch: {
          index: "task_embedding",
          path: "embedding",
          queryVector,
          numCandidates: Math.max(limit * 15, 100),
          limit: limit * (filter.device ? 2 : 1) + (filter.excludeTaskIds?.length ?? 0) + 5,
          filter: { status: "open", minLevel: { $lte: filter.maxMinLevel }, ...(filter.category ? { category: filter.category } : {}) },
        },
      },
      // The index knows no device lists, so tasks for another device are dropped here (that is why it asks for more).
      ...(filter.device ? [{ $match: { $and: doable } }] : []),
      { $project: { _id: 1, buyerId: 1, score: { $meta: "vectorSearchScore" } } },
    ]);
    return rows
      .filter((r) => !filter.excludeTaskIds?.includes(String(r._id)) && String(r.buyerId) !== filter.excludeBuyerId)
      .slice(0, limit)
      .map((r) => ({ id: String(r._id), score: r.score }));
  }

  if (filter.excludeBuyerId) base.buyerId = { $ne: new Types.ObjectId(filter.excludeBuyerId) };
  if (filter.excludeTaskIds?.length) base._id = { $nin: filter.excludeTaskIds.map((id) => new Types.ObjectId(id)) };
  const tasks = await Task.find(base).sort({ createdAt: -1 }).limit(BRUTE_FORCE_LIMIT).select("embedding").lean();
  return tasks
    .map((t) => ({ id: String(t._id), score: cosine(queryVector, t.embedding ?? []) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Embeds a task and stores the vector with the model name. Returns false when it could not. */
export async function embedTask(taskId: string, embedder: Embedder = getEmbedder()): Promise<boolean> {
  const t = await Task.findById(taskId).select("title category details").lean();
  if (!t) return false;
  const vector = await embedder.embed(taskText(t));
  await Task.updateOne({ _id: taskId }, { $set: { embedding: vector, embeddingModel: embedder.model, embeddedAt: new Date() } });
  return true;
}

/** Tasks with no vector, or a vector from another model (it must be re-embedded). Run by the sweep; `outOfTime` ends it early. */
export async function backfillEmbeddings(limit = 50, embedder: Embedder = getEmbedder(), outOfTime?: () => boolean): Promise<{ embedded: number; failed: number }> {
  const stale = await Task.find({ status: "open", $or: [{ embeddingModel: { $exists: false } }, { embeddingModel: { $ne: embedder.model } }] })
    .sort({ createdAt: -1 })
    .select("_id")
    .limit(limit)
    .lean();
  let embedded = 0;
  let failed = 0;
  for (const t of stale) {
    if (outOfTime?.()) break;
    try {
      if (await embedTask(String(t._id), embedder)) embedded++;
    } catch {
      failed++;
    }
  }
  return { embedded, failed };
}
