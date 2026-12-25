import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import type { NextRequest } from "next/server";
import { markSessionVerified } from "@/lib/mfa";
import MfaCredential from "@/models/MfaCredential";
import Passkey from "@/models/Passkey";
import PasskeyChallenge, { CHALLENGE_TTL_SECONDS } from "@/models/PasskeyChallenge";

/**
 * Passkeys (WebAuthn) as a second way to pass the admins' two-factor step. They are added only by an
 * admin who already has the authenticator app and has just proved it, so losing a passkey locks nobody
 * out. The device must check the person (fingerprint, face or PIN), not only be touched.
 */
export const MAX_PASSKEYS = 5;
const RP_NAME = "TaskHub";

/** The domain a passkey belongs to: the app's configured address, or the request's own in development. */
export function relyingParty(req: NextRequest): { rpID: string; origin: string } {
  const url = new URL(process.env.NEXTAUTH_URL || process.env.AUTH_URL || req.nextUrl.origin);
  return { rpID: url.hostname, origin: url.origin };
}

export async function hasAuthenticatorApp(userId: string): Promise<boolean> {
  return Boolean(await MfaCredential.exists({ userId, enabledAt: { $exists: true } }));
}

async function keepChallenge(userId: string, sid: string | undefined, purpose: "add" | "verify", challenge: string) {
  await PasskeyChallenge.updateOne({ userId, sid: sid ?? "", purpose }, { $set: { challenge, createdAt: new Date() } }, { upsert: true });
}

/** Reads and removes the challenge, so an answer to it counts once. */
async function takeChallenge(userId: string, sid: string | undefined, purpose: "add" | "verify"): Promise<string | null> {
  const row = await PasskeyChallenge.findOneAndDelete({ userId, sid: sid ?? "", purpose }).lean();
  if (!row || Date.now() - row.createdAt.getTime() > CHALLENGE_TTL_SECONDS * 1000) return null;
  return row.challenge;
}

export async function registrationOptions(req: NextRequest, user: { id: string; sid?: string; email: string }) {
  const existing = await Passkey.find({ userId: user.id }).lean();
  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: relyingParty(req).rpID,
    userName: user.email,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.credentialId, transports: p.transports })),
    authenticatorSelection: { userVerification: "required", residentKey: "preferred" },
  });
  await keepChallenge(user.id, user.sid, "add", options.challenge);
  return options;
}

export async function addPasskey(
  req: NextRequest,
  user: { id: string; sid?: string },
  response: RegistrationResponseJSON,
  name: string,
): Promise<{ ok: true; id: string } | { ok: false; reason: "failed" | "full" }> {
  const expectedChallenge = await takeChallenge(user.id, user.sid, "add");
  if (!expectedChallenge) return { ok: false, reason: "failed" };
  if ((await Passkey.countDocuments({ userId: user.id })) >= MAX_PASSKEYS) return { ok: false, reason: "full" };
  const { rpID, origin } = relyingParty(req);
  try {
    const result = await verifyRegistrationResponse({ response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
    if (!result.verified) return { ok: false, reason: "failed" };
    const { credential } = result.registrationInfo;
    const created = await Passkey.create({
      userId: user.id,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? [],
      name,
    });
    return { ok: true, id: String(created._id) };
  } catch {
    // The library throws for every way an answer can be wrong; a passkey already stored ends here too.
    return { ok: false, reason: "failed" };
  }
}

/** Null when this admin has no passkey (or no authenticator app, which a passkey never replaces). */
export async function authenticationOptions(req: NextRequest, user: { id: string; sid?: string }) {
  const keys = await Passkey.find({ userId: user.id }).lean();
  if (!keys.length || !(await hasAuthenticatorApp(user.id))) return null;
  const options = await generateAuthenticationOptions({
    rpID: relyingParty(req).rpID,
    allowCredentials: keys.map((p) => ({ id: p.credentialId, transports: p.transports })),
    userVerification: "required",
  });
  await keepChallenge(user.id, user.sid, "verify", options.challenge);
  return options;
}

/** True when the signature is right; the login session then counts as verified and stepped up. */
export async function verifyPasskey(req: NextRequest, user: { id: string; sid?: string }, response: AuthenticationResponseJSON): Promise<boolean> {
  const expectedChallenge = await takeChallenge(user.id, user.sid, "verify");
  if (!expectedChallenge || !(await hasAuthenticatorApp(user.id))) return false;
  const key = await Passkey.findOne({ userId: user.id, credentialId: String(response?.id ?? "") });
  if (!key) return false;
  const { rpID, origin } = relyingParty(req);
  try {
    const result = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: { id: key.credentialId, publicKey: new Uint8Array(key.publicKey), counter: key.counter, transports: key.transports },
      requireUserVerification: true,
    });
    if (!result.verified) return false;
    await Passkey.updateOne({ _id: key._id }, { $set: { counter: result.authenticationInfo.newCounter, lastUsedAt: new Date() } });
  } catch {
    return false;
  }
  await markSessionVerified(user.id, user.sid, Date.now());
  return true;
}
