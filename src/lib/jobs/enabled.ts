/**
 * Whether this web process does the background work itself. It does when there is no Redis, because then there is no
 * BullMQ worker either (the hosted demo: Vercel and a free Render service). With `REDIS_URL` set it never does.
 *
 * `INLINE_JOBS`: `0` switches it off, `1` switches it on everywhere. Left empty it is on in production only:
 * - on Vercel, the production deployment and nothing else. Vercel builds a preview of every pushed branch, often with the
 *   same database, and opens it for a screenshot; unmerged code must not close tasks or move coins there. A Vercel (or
 *   other Lambda) process that does not say which environment it is counts as "not production".
 * - elsewhere, `next start`. `next dev` stays out of it, since a developer's machine may point at a shared database.
 */
export function inlineJobsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.REDIS_URL) return false;
  const flag = env.INLINE_JOBS?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off") return false;
  if (flag === "1" || flag === "true" || flag === "on") return true;
  if (env.VERCEL || env.VERCEL_ENV || env.LAMBDA_TASK_ROOT) return env.VERCEL_ENV === "production";
  return env.NODE_ENV === "production";
}
