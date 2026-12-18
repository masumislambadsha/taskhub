import mongoose from "mongoose";
import type { JWT } from "next-auth/jwt";
import { connectDB } from "./db";
import User from "@/models/User";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  coins: number;
  image?: string;
};

type LeanUser = {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  role: string;
  coins: number;
  photoUrl?: string;
  status?: string;
  tokensInvalidBefore?: Date;
};

/**
 * The database could not answer the session check (no primary during an election, a timeout, a dropped connection).
 * This is NOT "not signed in": the session may be fine. It must never be turned into an authenticated request either,
 * so `auth()` throws it and the API answers 503 with Retry-After (src/lib/auth-unavailable.ts).
 */
export class AuthUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("The session could not be checked: the database is unavailable");
    this.name = "AuthUnavailableError";
    this.cause = cause;
  }
}

/** Set on the token (and on the session) while the database could not be reached. Never means "verified". */
export const AUTH_UNAVAILABLE_CLAIM = "authUnavailable";

/**
 * True when the token was issued before the account's "sign everyone out" moment (set when an unproven address is
 * proven by Google, and when a password is reset). A token with no issue time cannot be shown to be newer, so it
 * fails too. Compared in whole seconds, because that is how `iat` is stored.
 */
function issuedBeforeCutoff(iat: unknown, cutoff: Date | undefined): boolean {
  if (!cutoff) return false;
  if (typeof iat !== "number") return true;
  return iat < Math.floor(cutoff.getTime() / 1000);
}

async function findActiveUser(id: unknown, iat?: unknown): Promise<LeanUser | null> {
  // A missing or malformed id is an invalid session, not a database problem.
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) return null;
  let user: LeanUser | null;
  try {
    await connectDB();
    user = (await User.findById(id).lean()) as LeanUser | null;
  } catch (err) {
    throw new AuthUnavailableError(err);
  }
  if (!user || user.status === "suspended") return null;
  if (issuedBeforeCutoff(iat, user.tokensInvalidBefore)) return null;
  return user;
}

/** The session callback's mapping, kept here so the fail-closed rule can be tested. */
export function applyTokenToSession<S extends { user?: Record<string, unknown> }>(
  session: S,
  token: JWT | null | undefined,
): S & { authUnavailable?: boolean } {
  const out = session as S & { authUnavailable?: boolean };
  if (token && session.user) {
    session.user.id = token.id as string;
    session.user.role = token.role as string;
    session.user.sid = token.sid as string | undefined;
    session.user.coins = token.coins as number;
    session.user.image = (token.picture as string) ?? session.user.image;
    if ((token as Record<string, unknown>)[AUTH_UNAVAILABLE_CLAIM] === true) out.authUnavailable = true;
  }
  return out;
}

/** Throws unless the session was verified against the database. Fail closed: a flagged session is never returned. */
export function assertSessionVerified<S>(session: S): S {
  if (session && (session as { authUnavailable?: boolean }).authUnavailable === true) throw new AuthUnavailableError();
  return session;
}

/**
 * Refreshes the token from the database. The database is the only source of
 * role, coins, name and picture; whatever the client sends through
 * `useSession().update(...)` is ignored. Returns `null` when the user no longer
 * exists or is suspended: Auth.js clears the session cookie when the `jwt`
 * callback returns `null`.
 */
export async function refreshToken(
  token: JWT,
  // The jwt callback's trigger and client payload. Deliberately unused.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _event?: { trigger?: string; session?: unknown },
): Promise<JWT | null> {
  let user: LeanUser | null;
  try {
    user = await findActiveUser(token.id, token.iat);
  } catch (err) {
    if (!(err instanceof AuthUnavailableError)) throw err;
    // Keep the browser's cookie (the session may be fine) but mark the token: nothing in it is trusted until the next
    // successful check, because `assertSessionVerified` refuses a flagged session.
    (token as Record<string, unknown>)[AUTH_UNAVAILABLE_CLAIM] = true;
    return token;
  }
  if (!user) return null;
  delete (token as Record<string, unknown>)[AUTH_UNAVAILABLE_CLAIM];
  token.role = user.role;
  token.coins = user.coins;
  token.name = user.name;
  token.picture = user.photoUrl;
  return token;
}

/** The user a Bearer token stands for, or `null` if deleted or suspended. */
export async function resolveBearerUser(
  decoded: { id?: unknown; iat?: unknown } | null | undefined,
): Promise<SessionUser | null> {
  const user = await findActiveUser(decoded?.id, decoded?.iat);
  if (!user) return null;
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    coins: user.coins,
    image: user.photoUrl,
  };
}
