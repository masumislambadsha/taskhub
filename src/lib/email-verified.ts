/**
 * Whether the account counts as verified: it has `emailVerifiedAt`, or it predates verification (no
 * `emailVerificationRequired` flag), so deploying this never locks out an existing account before the backfill runs.
 */
export function isEmailVerified(u: { emailVerifiedAt?: Date | null; emailVerificationRequired?: boolean | null } | null | undefined): boolean {
  if (!u) return true;
  return Boolean(u.emailVerifiedAt) || !u.emailVerificationRequired;
}
