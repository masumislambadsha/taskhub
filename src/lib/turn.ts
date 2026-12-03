import { createHmac } from "node:crypto";

export const TURN_TTL_SECONDS = 60 * 60;

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const list = (v: string | undefined) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/**
 * The servers a browser uses to find a path for a call. STUN is free to share. TURN relays the media when a direct
 * connection fails, so it costs bandwidth: it gets a username that expires (coturn's `use-auth-secret` mode) and
 * a password derived from a secret that never leaves the server: `base64(HMAC-SHA1(secret, "<expiry>:<userId>"))`.
 * Without `TURN_URLS` and `TURN_SECRET` only STUN is returned and calls can fail behind strict networks.
 */
export function iceServersFor(userId: string, now = Date.now(), env = process.env): { iceServers: IceServer[]; expiresAt: number | null; relay: boolean } {
  const stun = list(env.STUN_URLS);
  const servers: IceServer[] = [{ urls: stun.length ? stun : ["stun:stun.l.google.com:19302"] }];
  const turnUrls = list(env.TURN_URLS);
  const secret = env.TURN_SECRET;
  if (turnUrls.length && secret) {
    const expiresAt = Math.floor(now / 1000) + TURN_TTL_SECONDS;
    const username = `${expiresAt}:${userId}`;
    const credential = createHmac("sha1", secret).update(username).digest("base64");
    servers.push({ urls: turnUrls, username, credential });
    return { iceServers: servers, expiresAt, relay: true };
  }
  return { iceServers: servers, expiresAt: null, relay: false };
}
