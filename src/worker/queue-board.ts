import { timingSafeEqual } from "node:crypto";
import type { Server } from "node:http";
import express, { type NextFunction, type Request, type Response } from "express";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import type { Queue } from "bullmq";

export const QUEUE_BOARD_BASE_PATH = "/admin/queues";

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Basic auth for the board. Behind Nginx this is the second lock, not the only one. */
export function basicAuth(user: string, password: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? "";
    if (header.startsWith("Basic ")) {
      const decoded = Buffer.from(header.slice(6), "base64").toString();
      const at = decoded.indexOf(":");
      if (at > -1 && sameSecret(decoded.slice(0, at), user) && sameSecret(decoded.slice(at + 1), password)) {
        return next();
      }
    }
    res.set("WWW-Authenticate", 'Basic realm="TaskHub queues"').status(401).send("Authentication required");
  };
}

export function createQueueBoardApp(queues: Queue[], user: string, password: string) {
  const adapter = new ExpressAdapter();
  adapter.setBasePath(QUEUE_BOARD_BASE_PATH);
  createBullBoard({ queues: queues.map((q) => new BullMQAdapter(q, { readOnlyMode: true })), serverAdapter: adapter });
  const app = express();
  app.disable("x-powered-by");
  app.use(QUEUE_BOARD_BASE_PATH, basicAuth(user, password), adapter.getRouter());
  return app;
}

/**
 * Starts the board on an internal port. It stays off unless QUEUE_BOARD_PASSWORD is set, and it is read-only:
 * it shows waiting, delayed and failed jobs but cannot retry, promote or delete them.
 */
export function startQueueBoard(queues: Queue[], env: NodeJS.ProcessEnv = process.env): Server | null {
  const password = env.QUEUE_BOARD_PASSWORD;
  if (!password) return null;
  const port = Number(env.QUEUE_BOARD_PORT) || 4101;
  return createQueueBoardApp(queues, env.QUEUE_BOARD_USER || "admin", password).listen(port);
}
