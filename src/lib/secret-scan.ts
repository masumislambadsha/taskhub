/**
 * A small secret scanner for CI: finds well-known credential formats in text. It is deliberately
 * narrow (few false alarms, so nobody ignores it) and is a backstop, not a replacement for GitHub's
 * own secret scanning and push protection, which know many more formats.
 */
export interface SecretRule {
  name: string;
  pattern: RegExp;
}

export const RULES: SecretRule[] = [
  { name: "private key block", pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/ },
  { name: "AWS access key ID", pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: "Stripe live secret key", pattern: /\b(?:sk|rk)_live_[0-9A-Za-z]{16,}\b/ },
  { name: "GitHub token", pattern: /\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{36,}\b|\bgithub_pat_[0-9A-Za-z_]{40,}\b/ },
  { name: "Anthropic API key", pattern: /\bsk-ant-(?:api|admin)[0-9]{2}-[0-9A-Za-z_-]{20,}\b/ },
  { name: "OpenAI-style secret key", pattern: /\bsk-(?!ant-)(?:proj-)?[0-9A-Za-z_-]{40,}\b/ },
  { name: "Slack token", pattern: /\bxox[abprs]-[0-9A-Za-z-]{20,}\b/ },
  { name: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Resend API key", pattern: /\bre_[0-9A-Za-z]{8,}_[0-9A-Za-z]{20,}\b/ },
  { name: "MongoDB URI with a password", pattern: /\bmongodb(?:\+srv)?:\/\/[^\s:@/]+:(?!\$\{|<|password|pass|secret|xxx|\*)[^\s@/]{6,}@(?!localhost|127\.0\.0\.1|mongo\b)[^\s/]+/i },
];

export interface Finding {
  file: string;
  line: number;
  rule: string;
}

/** A line can carry `secret-scan: allow` (with a reason before it) when a match is a known fake, such as a test fixture. */
export function scanText(file: string, text: string): Finding[] {
  const out: Finding[] = [];
  text.split("\n").forEach((line, i) => {
    if (line.includes("secret-scan: allow")) return;
    for (const r of RULES) if (r.pattern.test(line)) out.push({ file, line: i + 1, rule: r.name });
  });
  return out;
}
