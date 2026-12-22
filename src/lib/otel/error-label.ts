/**
 * What a span may say about a failure: the error's class and its code, never its message. A database's message holds
 * data (a MongoDB duplicate-key error quotes the duplicated value, such as an e-mail address; a Redis error can repeat
 * the arguments of the command), and a trace backend is not where that belongs.
 */
export function safeErrorLabel(err: unknown): string {
  if (!err || typeof err !== "object") return "error";
  const e = err as { name?: unknown; code?: unknown; codeName?: unknown; message?: unknown };
  const parts: string[] = [];
  if (typeof e.name === "string" && /^[A-Za-z0-9_]{1,60}$/.test(e.name)) parts.push(e.name);
  if (typeof e.codeName === "string" && /^[A-Za-z0-9_]{1,60}$/.test(e.codeName)) parts.push(e.codeName);
  else if (typeof e.code === "number" || (typeof e.code === "string" && /^[A-Za-z0-9_]{1,40}$/.test(e.code))) parts.push(String(e.code));
  // A Redis server error starts with its code in capitals ("WRONGTYPE ...", "READONLY ..."): keep that word, not the rest.
  else if (typeof e.message === "string") {
    const first = /^([A-Z]{3,20})\b/.exec(e.message);
    if (first) parts.push(first[1]);
  }
  return parts.join(" ") || "error";
}
