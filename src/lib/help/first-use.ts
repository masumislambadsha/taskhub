import { logger } from "@/lib/logger";
import { inlineJobsEnabled } from "@/lib/jobs/enabled";
import HelpChunk from "@/models/HelpChunk";
import type { Embedder } from "@/lib/search/embeddings";
import { HELP_DIR, ingestHelp } from "./ingest";

/** The person asking waits for this, so it ends after a while; the next run of the background jobs loads the rest. */
const MAX_WAIT_MS = 20_000;

let loading: Promise<boolean> | null = null;

/**
 * Loads the help articles when none are stored and no worker process is going to do it (a fresh database behind an app
 * without Redis), so the first question already has something to be answered from. Questions that arrive together share
 * one load. Returns true when articles were stored. Never throws: without articles the bot declines, as before.
 */
export async function loadHelpIfEmpty(embedder: Embedder): Promise<boolean> {
  if (!inlineJobsEnabled()) return false;
  if (loading) return loading;
  if (await HelpChunk.exists({})) return false;
  const until = Date.now() + MAX_WAIT_MS;
  loading ??= ingestHelp(HELP_DIR, embedder, () => Date.now() > until)
    .then((r) => {
      logger.info(r, "help articles loaded on first use");
      return r.reembedded.length > 0;
    })
    .catch((err) => {
      logger.warn({ err }, "could not load the help articles");
      return false;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}
