/**
 * A local PRODUCTION stack with demo data, for scripts that drive the real app (the demo video).
 *
 * Same recipe as `scripts/measure-stack.ts` and `scripts/demo-screenshots.ts`: an in-memory MongoDB
 * replica set whose name contains "demo", the shared `seedDemo`, `next build` (skippable), `next start`
 * and the realtime server. Only processes started here are ever stopped: each child is started in its
 * own process group and that group is killed by its PID. No Redis is started (REDIS_URL is empty).
 * Nothing talks to a real database or a payment, email or AI service.
 */
import { spawn, type ChildProcess } from "node:child_process";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { seedDemo, type DemoPasswords } from "@/lib/demo/demo";

export type LocalStack = {
  base: string;
  mongoUri: string;
  passwords: DemoPasswords;
  /** PIDs of the processes this stack started (for the "nothing left running" check). */
  pids: () => number[];
  stop: () => Promise<void>;
};

export type StackOptions = { webPort: number; socketPort: number; dbName: string; skipBuild?: boolean; passwords: DemoPasswords };

const secret = "demo-video-secret-demo-video-secret-123456";

async function waitFor(url: string, ms = 180_000): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${url} did not come up in ${ms / 1000}s`);
}

export async function startLocalStack(opts: StackOptions): Promise<LocalStack> {
  const children: ChildProcess[] = [];
  let mongod: MongoMemoryReplSet | undefined;
  let stopped = false;

  const killGroup = (c: ChildProcess) => {
    if (!c.pid) return;
    try {
      process.kill(-c.pid, "SIGKILL"); // the group this script created, never anyone else's
    } catch {
      // already gone
    }
  };
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    children.forEach(killGroup);
    await mongoose.disconnect().catch(() => undefined);
    await mongod?.stop().catch(() => undefined);
  };
  const start = (name: string, cmd: string, args: string[], env: Record<string, string>) => {
    const p = spawn(cmd, args, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true });
    p.stdout?.on("data", (d) => process.env.DEMO_VERBOSE && process.stdout.write(`[${name}] ${d}`));
    p.stderr?.on("data", (d) => process.env.DEMO_VERBOSE && process.stderr.write(`[${name}] ${d}`));
    children.push(p);
    return p;
  };

  try {
    mongod = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const mongoUri = mongod.getUri(opts.dbName);
    const base = `http://localhost:${opts.webPort}`;
    await mongoose.connect(mongoUri);
    console.log("Seeded:", JSON.stringify(await seedDemo(opts.passwords)));
    await mongoose.disconnect();

    const env: Record<string, string> = {
      MONGODB_URI: mongoUri,
      NEXTAUTH_SECRET: secret,
      AUTH_SECRET: secret,
      NEXTAUTH_URL: base,
      NEXT_PUBLIC_APP_URL: base,
      AUTH_TRUST_HOST: "true",
      SOCKET_JWT_SECRET: secret,
      NEXT_PUBLIC_SOCKET_URL: `http://localhost:${opts.socketPort}`,
      MFA_ENFORCED: "false",
      LOG_LEVEL: "silent",
      REDIS_URL: "",
      INLINE_JOBS: "0", // the recordings show the seeded data
      NODE_ENV: "production",
    };
    start("socket", "node", ["server/index.js"], { ...env, PORT: String(opts.socketPort), ALLOWED_ORIGINS: base });
    const next = "node_modules/next/dist/bin/next";
    if (!opts.skipBuild) {
      await new Promise<void>((resolve, reject) => {
        const b = spawn("node", [next, "build"], { env: { ...process.env, ...env } as NodeJS.ProcessEnv, stdio: "inherit", detached: true });
        children.push(b);
        b.on("exit", (c) => (c === 0 ? resolve() : reject(new Error(`next build failed (exit ${c})`))));
      });
    }
    start("web", "node", [next, "start", "-p", String(opts.webPort)], env);
    await waitFor(`${base}/api/health`);
    await waitFor(`http://localhost:${opts.socketPort}/health`);
    return {
      base,
      mongoUri,
      passwords: opts.passwords,
      pids: () => children.map((c) => c.pid).filter((p): p is number => !!p),
      stop,
    };
  } catch (err) {
    await stop();
    throw err;
  }
}
