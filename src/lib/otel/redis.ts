import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { tracingActive } from "./index";

interface RedisLike {
  sendCommand: (command: { name: string }, ...rest: unknown[]) => unknown;
}

const wrapped = new WeakSet<object>();

/**
 * Puts a span around every command an ioredis client sends (pipelines and `multi` send their commands the
 * same way, so they are covered). Only the command name is recorded, never keys or values. Returns the same
 * client, patched in place; with tracing off it returns it untouched. Wrap a client right after creating it:
 * `traceRedis(new Redis(url))`.
 */
export function traceRedis<T extends object>(client: T): T {
  if (!tracingActive() || wrapped.has(client)) return client;
  const c = client as unknown as RedisLike;
  if (typeof c.sendCommand !== "function") return client;
  wrapped.add(client);
  const tracer = trace.getTracer("taskhub.redis");
  const original = c.sendCommand.bind(client);
  c.sendCommand = (command, ...rest) => {
    const name = String(command?.name ?? "command").toUpperCase();
    const span = tracer.startSpan(`redis ${name}`, { kind: SpanKind.CLIENT, attributes: { "db.system.name": "redis", "db.operation.name": name } });
    let result: unknown;
    try {
      result = original(command, ...rest);
    } catch (err) {
      span.setStatus({ code: SpanStatusCode.ERROR, message: err instanceof Error ? err.message.slice(0, 200) : "error" });
      span.end();
      throw err;
    }
    if (result && typeof (result as Promise<unknown>).then === "function") {
      (result as Promise<unknown>).then(
        () => span.end(),
        (err: unknown) => {
          span.setStatus({ code: SpanStatusCode.ERROR, message: err instanceof Error ? err.message.slice(0, 200) : "error" });
          span.end();
        },
      );
    } else {
      span.end();
    }
    return result;
  };
  return client;
}
