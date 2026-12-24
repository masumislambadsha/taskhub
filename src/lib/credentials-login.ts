import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { clientIp, consume, resetLimit } from "@/lib/ratelimit";
import { isSharedDemoEmail } from "@/lib/demo-accounts";
import { noteDevice } from "@/lib/fraud/signals";

/** A blocked sign-in. `auth.ts` turns it into the Auth.js error whose code carries the wait. */
export class LoginRateLimited extends Error {
  constructor(public retryAfterSeconds: number) {
    super("Too many sign-in attempts");
  }
}

export interface LoginUser {
  id: string;
  name: string;
  email: string;
  image?: string;
  role: string;
  coins: number;
}

/**
 * Checks an email and password. Every attempt counts against the account (5 in
 * 15 minutes) and against the IP (30 in 15 minutes), whether or not the account
 * exists, so the limit does not reveal which emails are registered. A correct
 * password clears the account's count: someone who mistyped a few times is not
 * locked out after getting in.
 *
 * Returns the user, or null for a wrong email or password. Throws
 * `LoginRateLimited` when blocked, and an error for a suspended account.
 */
export async function authorizeCredentials(
  credentials: Partial<Record<"email" | "password", unknown>> | undefined,
  request?: { headers?: Headers },
): Promise<LoginUser | null> {
  // Auth.js passes a JSON body through as it is, so these can be objects such as `{ "$ne": "" }`. Left alone, an
  // object would reach the query below as an operator. Only text is an email or a password.
  if (typeof credentials?.email !== "string" || typeof credentials?.password !== "string") return null;
  if (!credentials.email || !credentials.password) return null;

  const email = credentials.email.toLowerCase();
  const ip = request?.headers ? clientIp(request.headers) : "unknown";
  // The password of a demo account is printed on the login page. A lock on that account protects nothing and would let
  // one visitor shut out all the others, so only the limit per IP counts there.
  const limits = await Promise.all([consume("login_ip", ip), ...(isSharedDemoEmail(email) ? [] : [consume("login_account", email)])]);
  if (limits.some((l) => !l.ok)) throw new LoginRateLimited(Math.max(...limits.map((l) => l.retryAfterSeconds)));

  await connectDB();
  const user = await User.findOne({ email: credentials.email });
  if (!user || !user.passwordHash) return null;
  if (user.status === "suspended") throw new Error("Account suspended");
  const valid = await bcrypt.compare(credentials.password, user.passwordHash);
  if (!valid) return null;

  await resetLimit("login_account", email);
  if (request?.headers) {
    await noteDevice({ id: user._id.toString(), email: user.email }, request.headers, "login");
  }
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    image: user.photoUrl,
    role: user.role,
    coins: user.coins,
  };
}
