import "./instrument";
import http from "node:http";
import * as Sentry from "@sentry/node";
import mongoose from "mongoose";
import Redis from "ioredis";
import { connectDB } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { startAutoApproveWorker, type AutoApproveRuntime } from "./auto-approve";
import { createWorkerMetrics } from "./metrics";
import { startQueueBoard } from "./queue-board";
import type { Server } from "node:http";
import { ingestHelp } from "@/lib/help/ingest";
import { initTracing, type TracingHandle } from "@/lib/otel";
import { traceRedis } from "@/lib/otel/redis";

const log = createLogger("worker");

const HEALTH_PORT = Number(process.env.WORKER_HEALTH_PORT) || 4100;
const REDIS_URL = process.env.REDIS_URL;
const RECONNECT_DELAY_MS = 5000;
const SHUTDOWN_TIMEOUT_MS = 10000;

let shuttingDown = false;
let autoApprove: AutoApproveRuntime | null = null;
let queueBoard: Server | null = null;
let tracing: TracingHandle | null = null;

const redis = REDIS_URL
  ? new Redis(REDIS_URL, {
      // BullMQ (Phase 1) needs null here; keep retrying while Redis is down.
      maxRetriesPerRequest: null,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    })
  : null;

redis?.on("error", () => {
  // Reported through /health. ioredis keeps reconnecting on its own.
});
redis?.on("ready", () => log.info("redis connected"));
redis?.on("close", () => {
  if (!shuttingDown) log.warn("redis connection closed");
});

function mongoOk(): boolean {
  return mongoose.connection.readyState === 1;
}

function redisOk(): boolean {
  return redis !== null && redis.status === "ready";
}

async function connectMongoWithRetry(): Promise<void> {
  while (!shuttingDown) {
    try {
      await connectDB();
      log.info("mongodb connected");
      return;
    } catch {
      log.warn(
        { retryInMs: RECONNECT_DELAY_MS },
        "mongodb connection failed, retrying",
      );
      await new Promise((resolve) => setTimeout(resolve, RECONNECT_DELAY_MS));
    }
  }
}

const metricsRegistry = createWorkerMetrics(() => autoApprove?.queue ?? null);

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/metrics") {
    // Internal port only: Prometheus scrapes it on the Docker network.
    metricsRegistry
      .metrics()
      .then((body) => {
        res.writeHead(200, { "Content-Type": metricsRegistry.contentType });
        res.end(body);
      })
      .catch((err) => {
        log.error({ err }, "metrics collection failed");
        res.writeHead(500);
        res.end();
      });
    return;
  }
  if (req.method === "GET" && req.url === "/health") {
    const checks = {
      mongo: { ok: mongoOk() },
      redis: { ok: redisOk(), configured: redis !== null },
      autoApprove: { ok: autoApprove !== null },
    };
    const ok = checks.mongo.ok && checks.redis.ok && checks.autoApprove.ok;
    res.writeHead(ok ? 200 : 503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: ok ? "ok" : "error", checks }));
    return;
  }
  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  log.info({ signal }, "signal received, shutting down");

  const forceExit = setTimeout(() => {
    log.error("shutdown timed out, forcing exit");
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExit.unref();

  try {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
    // Stop taking jobs before the connections go away.
    queueBoard?.close();
    queueBoard?.closeAllConnections();
    await autoApprove?.close();
    if (redis) {
      if (redis.status === "ready") await redis.quit();
      else redis.disconnect();
    }
    // Disconnecting while a connection attempt is in flight would hang.
    if (mongoOk()) await mongoose.disconnect();
    log.info("shutdown complete");
    await Sentry.close(2000);
    await tracing?.shutdown();
    process.exit(0);
  } catch (err) {
    log.error({ err }, "error during shutdown");
    Sentry.captureException(err);
    await Sentry.close(2000);
    await tracing?.shutdown();
    process.exit(1);
  }
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

server.listen(HEALTH_PORT, () => {
  log.info(
    { healthPort: HEALTH_PORT, version: process.env.GIT_SHA || "dev" },
    "started",
  );
  if (!REDIS_URL) log.warn("REDIS_URL is not set");
});

async function start(): Promise<void> {
  // OpenTelemetry tracing: a no-op unless OTEL_EXPORTER_OTLP_ENDPOINT is set. Before the first database call.
  tracing = await initTracing("taskhub-worker");
  if (redis) traceRedis(redis);
  await connectMongoWithRetry();
  // The help articles are part of the deploy: embed what changed (nothing happens when they are the same).
  ingestHelp()
    .then((r) => log.info(r, "help articles ingested"))
    .catch((err) => log.warn({ err }, "help ingestion failed"));
  if (!redis || shuttingDown) return;
  try {
    autoApprove = await startAutoApproveWorker(redis);
    log.info("auto-approve worker started");
    queueBoard = startQueueBoard([autoApprove.queue]);
    if (queueBoard) log.info("queue board listening (read-only, internal port)");
  } catch (err) {
    log.error({ err }, "auto-approve worker failed to start");
    Sentry.captureException(err);
  }
}

void start();
