export type UsernameCheck = "match" | "mismatch" | "unknown";

/**
 * A username in a comparable form: lower case, no leading "@", no spaces or
 * quotes, and look-alike characters folded together (a screenshot read by a model
 * often confuses l, I, 1 and | or 0 and O). Different accounts that differ in a
 * letter other than those still compare as different.
 */
export function normalizeUsername(raw: string | null | undefined): string {
  return (raw ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/^["'`\u201c\u2018(\[]+|["'`\u201d\u2019)\]]+$/g, "")
    .replace(/^@+/, "")
    .replace(/\s+/g, "")
    .replace(/[1i|!]/g, "l")
    .replace(/0/g, "o");
}

/**
 * Compares the username visible in a screenshot with the one the worker stated.
 * "unknown" when either is missing: that is never a problem by itself. "mismatch"
 * is only a signal for a person; nothing is rejected or penalised because of it.
 */
export function compareUsernames(visible: string | null | undefined, stated: string | null | undefined): UsernameCheck {
  const a = normalizeUsername(visible);
  const b = normalizeUsername(stated);
  if (!a || !b) return "unknown";
  return a === b ? "match" : "mismatch";
}
