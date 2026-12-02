# Semantic search and recommendations

How it works, and exactly what has and has not been verified.

## Pieces

- `src/lib/search/embeddings.ts`: the embedder. `voyage` (a real embeddings model, set `VOYAGE_API_KEY`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`) or the local `hash` embedder (no key, matches shared words only, not meaning). The model name is stored on every task vector; a different model means the task is re-embedded by the sweep.
- `src/lib/search/vector.ts`: cosine, mean vector, reciprocal rank fusion, `vectorSearch`, `embedTask`, `backfillEmbeddings`.
- `src/lib/search/hybrid.ts`: keyword + vector search merged by reciprocal rank fusion, the worker taste profile (mean vector of tasks approved in the last 60 days, refreshed by the sweep), recommendations with re-ranking (70% similarity, 20% freshness, 10% reward) and a newest-tasks fallback for a worker with no history, and `hitRateAtK` for the offline check.
- Routes: `GET /api/v1/tasks/search?q=`, `GET /api/v1/tasks/recommended`, `POST /api/v1/tasks/reco-events` (impressions and clicks for "recommended" and "latest").
- A new task is embedded by a queued `embed-task` job; the 15-minute sweep embeds anything missed.

## Atlas Vector Search

`vectorSearch` runs `$vectorSearch` when `ATLAS_VECTOR_SEARCH=1`, against an index named `task_embedding` on the `tasks` collection. Set `numDimensions` to `EMBEDDING_DIMENSIONS`:

```json
{
  "fields": [
    { "type": "vector", "path": "embedding", "numDimensions": 1024, "similarity": "cosine" },
    { "type": "filter", "path": "status" },
    { "type": "filter", "path": "minLevel" },
    { "type": "filter", "path": "category" }
  ]
}
```

Without Atlas (local development, tests) it computes exact cosine similarity over the 5,000 newest open tasks in the application. That is the same ranking for that many tasks, but it does not scale past it.

## What was measured

20 labelled queries over a 12-task corpus, using the **local hashing embedder** (`src/lib/search/search.test.ts`): 12 of 12 word-based queries found a relevant task in the top 3, and 4 of 8 meaning-based queries did (for example "digitize paper records" does not share words with "Enter data from receipts into a spreadsheet"). This shows the pipeline works and that the local embedder is lexical; it says nothing about how a real embedding model performs.

## What was not verified

- `$vectorSearch` against Atlas (this environment has no Atlas).
- A real embeddings model (no key). The Voyage client is tested against a stubbed `fetch` only.
- The offline hit rate at 10 on real data (`hitRateAtK` is tested on small cases) and the click-through comparison of the two lists (events are logged, nothing has been collected).
- Caching popular query embeddings in Redis for 24 hours: not built.
