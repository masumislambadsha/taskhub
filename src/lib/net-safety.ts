import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { ERROR_SENTENCES } from "@/lib/error-codes";

/**
 * Outgoing requests to addresses a user gave us (webhook endpoints) must not reach our own network.
 * A user could otherwise point a webhook at localhost, a database, the cloud metadata service
 * (169.254.169.254) or another service on the private network and read or trigger things from the inside.
 */

function v4ToInt(ip: string): number {
  return ip.split(".").reduce((n, part) => n * 256 + Number(part), 0);
}

const V4_BLOCKS: Array<[string, number]> = [
  ["0.0.0.0", 8], // "this" network
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, including the cloud metadata address
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, including broadcast
];

/** True for loopback, private, link-local, reserved and multicast addresses (IPv4 and IPv6). */
export function isPrivateAddress(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) {
    const n = v4ToInt(ip);
    return V4_BLOCKS.some(([base, bits]) => {
      const size = 2 ** (32 - bits);
      return n >= v4ToInt(base) && n < v4ToInt(base) + size;
    });
  }
  if (kind === 6) {
    const lower = ip.toLowerCase();
    // An IPv4 address written as IPv6 (mapped ::ffff:a.b.c.d, compatible ::a.b.c.d, ::ffff:0:a.b.c.d, in any
    // spelling) is judged as the IPv4 address it contains.
    const groups = expandV6(lower);
    if (groups) {
      const zeroTo = (n: number) => groups.slice(0, n).every((g) => g === 0);
      const embedded = [(groups[6] >> 8) & 255, groups[6] & 255, (groups[7] >> 8) & 255, groups[7] & 255].join(".");
      const compat = zeroTo(6); // ::a.b.c.d
      const mapped = zeroTo(5) && groups[5] === 0xffff; // ::ffff:a.b.c.d
      const siit = zeroTo(4) && groups[4] === 0xffff && groups[5] === 0; // ::ffff:0:a.b.c.d
      if (compat || mapped || siit) return isPrivateAddress(embedded);
    }
    if (lower === "::" || lower === "::1") return true;
    const first = parseInt(lower.split(":")[0] || "0", 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    if (lower.startsWith("64:ff9b:")) return true; // NAT64: could reach an IPv4 address we cannot see
    if (lower.startsWith("2001:db8")) return true; // documentation
    return false;
  }
  return true; // not an IP at all: never trust it
}

/** The eight 16-bit groups of an IPv6 address (any valid spelling, including a trailing dotted IPv4), or null. */
function expandV6(ip: string): number[] | null {
  let text = ip.split("%")[0];
  const dotted = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(text);
  if (dotted) {
    const o = dotted[2].split(".").map(Number);
    if (o.some((n) => n > 255)) return null;
    text = `${dotted[1]}${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
  const all = [...head, ...Array(fill).fill("0"), ...tail];
  if (all.length !== 8 || all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return all.map((g) => parseInt(g, 16));
}

export class UnsafeUrlError extends Error {}

/** In tests only, a receiver on localhost is needed. Never honoured in production. */
function allowPrivate(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.WEBHOOK_ALLOW_PRIVATE === "1";
}

export type WebhookUrlProblem = "WEBHOOK_URL_INVALID" | "WEBHOOK_URL_HTTPS" | "WEBHOOK_URL_CREDENTIALS" | "WEBHOOK_URL_NOT_ALLOWED";

/** The URL when it may be called at all (the address itself is checked when connecting), or the code of what is wrong with it. */
export function checkWebhookUrl(raw: string): { ok: true; url: URL } | { ok: false; code: WebhookUrlProblem } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, code: "WEBHOOK_URL_INVALID" };
  }
  if (url.protocol !== "https:" && !(allowPrivate() && url.protocol === "http:")) return { ok: false, code: "WEBHOOK_URL_HTTPS" };
  if (url.username || url.password) return { ok: false, code: "WEBHOOK_URL_CREDENTIALS" };
  if (url.hostname === "" || url.hostname === "localhost" || url.hostname.endsWith(".localhost") || url.hostname.endsWith(".internal") || url.hostname.endsWith(".local")) {
    if (!allowPrivate()) return { ok: false, code: "WEBHOOK_URL_NOT_ALLOWED" };
  }
  if (net.isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateAddress(url.hostname.replace(/^\[|\]$/g, "")) && !allowPrivate()) {
    return { ok: false, code: "WEBHOOK_URL_NOT_ALLOWED" };
  }
  return { ok: true, url };
}

/**
 * A DNS lookup that refuses private addresses. It runs when the socket connects, on the address it is
 * about to use, so a name that answers with a public address when checked and a private one when
 * connected to (DNS rebinding) is still caught.
 */
export const safeLookup: typeof dns.lookup = ((hostname: string, options: dns.LookupOptions | number | undefined, callback: (...args: unknown[]) => void) => {
  const opts = typeof options === "number" ? { family: options } : (options ?? {});
  dns.lookup(hostname, { ...opts, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const list = addresses as dns.LookupAddress[];
    const bad = list.find((a) => isPrivateAddress(a.address));
    if (bad && !allowPrivate()) return callback(new UnsafeUrlError(`${hostname} resolves to a private address`));
    if (opts.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}) as typeof dns.lookup;

export interface SafeResponse {
  status: number;
  body: string;
}

/**
 * POSTs a body to a user-supplied URL with the protections: https only, no private addresses, no redirects
 * (a 3xx is returned as it is, never followed), a timeout, and a cap on how much of the answer is read.
 */
export function safePost(rawUrl: string, body: string, headers: Record<string, string>, opts: { timeoutMs?: number; maxBytes?: number } = {}): Promise<SafeResponse> {
  const checked = checkWebhookUrl(rawUrl);
  if (!checked.ok) return Promise.reject(new UnsafeUrlError(ERROR_SENTENCES[checked.code]));
  const { url } = checked;
  const timeoutMs = opts.timeoutMs ?? 10_000;
  const maxBytes = opts.maxBytes ?? 64 * 1024;
  const client = url.protocol === "https:" ? https : http;

  return new Promise((resolve, reject) => {
    const req = client.request(
      url,
      { method: "POST", headers: { ...headers, "content-length": String(Buffer.byteLength(body)) }, lookup: safeLookup as never, timeout: timeoutMs },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size <= maxBytes) chunks.push(c);
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error(`timeout after ${timeoutMs / 1000} s`)));
    req.on("error", reject);
    req.end(body);
  });
}
