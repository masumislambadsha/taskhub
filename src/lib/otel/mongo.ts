import { SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import { tracingActive } from "./index";
import { safeErrorLabel } from "./error-label";

/** The driver's own housekeeping: not worth a span each. */
const IGNORED = new Set(["hello", "ismaster", "isMaster", "ping", "saslStart", "saslContinue", "endSessions", "buildInfo", "getnonce"]);
const MAX_OPEN = 10_000;

interface CommandEvent {
  requestId: number;
  commandName: string;
  databaseName: string;
  command: Record<string, unknown>;
}
interface FailedEvent {
  requestId: number;
  failure: unknown;
}
interface SucceededEvent {
  requestId: number;
}
interface Monitorable {
  on(event: "commandStarted", fn: (e: CommandEvent) => void): unknown;
  on(event: "commandSucceeded", fn: (e: SucceededEvent) => void): unknown;
  on(event: "commandFailed", fn: (e: FailedEvent) => void): unknown;
}

const attached = new WeakSet<object>();

/**
 * One span per MongoDB command, made from the driver's command monitoring events (the connection must be
 * opened with `monitorCommands: true`, which `connectDB` does only when tracing is on). Only the command name,
 * database and collection are recorded: never a filter, a document or any other value, because those hold user
 * data. Does nothing when tracing is off, and attaches once per client.
 */
export function attachMongoTracing(client: Monitorable): void {
  if (!tracingActive() || attached.has(client)) return;
  attached.add(client);
  const tracer = trace.getTracer("taskhub.mongodb");
  const open = new Map<number, Span>();
  client.on("commandStarted", (e) => {
    if (IGNORED.has(e.commandName)) return;
    const first = e.command?.[e.commandName];
    const collection = typeof first === "string" ? first : typeof e.command?.collection === "string" ? (e.command.collection as string) : undefined;
    const span = tracer.startSpan(collection ? `${e.commandName} ${e.databaseName}.${collection}` : `${e.commandName} ${e.databaseName}`, {
      kind: SpanKind.CLIENT,
      attributes: { "db.system.name": "mongodb", "db.operation.name": e.commandName, "db.namespace": e.databaseName, ...(collection ? { "db.collection.name": collection } : {}) },
    });
    if (open.size >= MAX_OPEN) {
      // A command that never reported back would otherwise leak: drop the oldest.
      const oldest = open.keys().next().value as number;
      open.get(oldest)?.end();
      open.delete(oldest);
    }
    open.set(e.requestId, span);
  });
  client.on("commandSucceeded", (e) => {
    const span = open.get(e.requestId);
    if (!span) return;
    open.delete(e.requestId);
    span.end();
  });
  client.on("commandFailed", (e) => {
    const span = open.get(e.requestId);
    if (!span) return;
    open.delete(e.requestId);
    // Never the driver's message: a duplicate-key error quotes the value (an e-mail address, a token hash).
    span.setStatus({ code: SpanStatusCode.ERROR, message: safeErrorLabel(e.failure) });
    span.end();
  });
}
