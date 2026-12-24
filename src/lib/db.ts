import mongoose from "mongoose";
import { logger } from "@/lib/logger";
import { otelEnabled } from "@/lib/otel/config";
import { attachMongoTracing } from "@/lib/otel/mongo";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var mongoose: MongooseCache;
}

const cached: MongooseCache = global.mongoose || { conn: null, promise: null };
global.mongoose = cached;

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

async function connectWithRetry(
  retries = MAX_RETRIES,
): Promise<typeof mongoose> {
  const MONGODB_URI = process.env.MONGODB_URI;
  if (!MONGODB_URI) {
    throw new Error("Please define the MONGODB_URI environment variable");
  }

  try {
    const connected = await mongoose.connect(MONGODB_URI, {
      bufferCommands: false,
      serverSelectionTimeoutMS: 10000,
      // Command events are only emitted (and cost a little) when OpenTelemetry tracing is on.
      monitorCommands: otelEnabled(),
      // Vercel starts a server for almost every first visitor of a quiet site. Creating collections and indexes there
      // sends about a hundred commands ahead of the page's own, so the deployment does it (scripts/db-indexes.ts).
      // Everywhere else a server starts once, and an empty database is ready by itself.
      ...(process.env.VERCEL ? { autoCreate: false, autoIndex: false } : {}),
    });
    if (otelEnabled()) attachMongoTracing(connected.connection.getClient());
    return connected;
  } catch (err) {
    if (retries > 0) {
      logger.warn(
        { retriesLeft: retries },
        "MongoDB connection failed, retrying",
      );
      await new Promise((res) => setTimeout(res, RETRY_DELAY_MS));
      return connectWithRetry(retries - 1);
    }
    throw err;
  }
}

export async function connectDB() {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = connectWithRetry().catch((err) => {
      
      cached.promise = null;
      throw err;
    });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
