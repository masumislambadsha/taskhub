import { cache } from "react";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { decode } from "next-auth/jwt";
import { headers } from "next/headers";
import { CredentialsSignin } from "next-auth";
import { LoginRateLimited, authorizeCredentials } from "@/lib/credentials-login";
import { randomUUID } from "node:crypto";
import { connectDB } from "./db";
import { applyTokenToSession, assertSessionVerified, refreshToken, resolveBearerUser } from "./auth-session";
import User from "@/models/User";
import { ensureGoogleUser, googleEmailVerified } from "@/lib/google-signin";

/** Auth.js cannot answer 429, so a blocked sign-in fails with this code and the login page shows the wait. */
class TooManyLoginAttempts extends CredentialsSignin {
  constructor(retryAfterSeconds: number) {
    super();
    this.code = `rate_limited:${retryAfterSeconds}`;
  }
}

const { handlers, auth: nextAuthAuth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        try {
          return await authorizeCredentials(credentials, request);
        } catch (err) {
          if (err instanceof LoginRateLimited) throw new TooManyLoginAttempts(err.retryAfterSeconds);
          throw err;
        }
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        if (!googleEmailVerified(profile)) return false;
        await ensureGoogleUser(user);
      }
      return true;
    },
    async jwt({ token, user, trigger, session }) {
      if (user) {
        // A fresh sign-in: Auth.js has not stamped the token yet, and `refreshToken` compares its issue time
        // with the account's "sign everyone out" moment.
        token.iat = Math.floor(Date.now() / 1000);
        if (user.id && !user.id.match(/^[0-9a-fA-F]{24}$/) && user.email) {
          await connectDB();
          const dbUser = await User.findOne({
            email: user.email as string,
          }).lean();
          if (dbUser) token.id = dbUser._id.toString();
        } else {
          token.id = user.id;
        }
        token.role = (user as { role?: string }).role;
        token.coins = (user as { coins?: number }).coins;
        // A fresh random ID per login. The server remembers, against this ID,
        // whether this login has proved the admin second factor.
        token.sid = randomUUID();
      }
      // Never take anything from the client's update() payload: the database
      // is the only source of role, coins and profile. A null return ends the
      // session (deleted or suspended user).
      return refreshToken(token, { trigger, session });
    },
    async session({ session, token }) {
      return applyTokenToSession(session as never, token) as typeof session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: { strategy: "jwt" },
  secret: process.env.NEXTAUTH_SECRET,
});

/**
 * Who is signed in. Every call reads the account from the database, so that a ban or a new role counts at once. While a
 * page is made, the layout, the page and its parts share one answer (React `cache`); in API routes every call still reads.
 */
export const auth = cache(async () => {
  // Throws AuthUnavailableError when the database could not check the session (answered 503, never 401).
  const session = await nextAuthAuth();
  if (session) return assertSessionVerified(session);

  const h = await headers();
  const authHeader = h.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    let decoded: { id?: unknown; iat?: unknown } | null = null;
    try {
      const token = authHeader.slice(7);
      const url = process.env.NEXTAUTH_URL || "http://localhost:3000";
      const salt = url.startsWith("https://") ? "__Secure-authjs.session-token" : "authjs.session-token";
      decoded = await decode({ token, salt, secret: process.env.NEXTAUTH_SECRET! });
    } catch {
      // An invalid or forged token is not a session.
    }
    // A database failure here propagates as AuthUnavailableError; only a verified user is returned.
    const user = await resolveBearerUser(decoded);
    if (user) return { user };
  }

  return session;
});

export { handlers, signIn, signOut };
