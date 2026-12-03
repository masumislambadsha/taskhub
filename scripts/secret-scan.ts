/** `npm run secrets:scan` (CI): scans every tracked text file for well-known credential formats. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { scanText, type Finding } from "../src/lib/secret-scan";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const SKIP = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|pdf|zip|lock)$|package-lock\.json$/i;
const findings: Finding[] = [];
for (const f of files) {
  if (SKIP.test(f)) continue;
  let text: string;
  try {
    text = readFileSync(f, "utf8");
  } catch {
    continue;
  }
  if (text.includes("\u0000")) continue; // binary
  findings.push(...scanText(f, text));
}
if (findings.length) {
  for (const x of findings) console.error(`${x.file}:${x.line}  ${x.rule}`);
  console.error(`\n${findings.length} possible secret(s). Remove and rotate them; if a match is a known fake, add "secret-scan: allow" to its line with a reason.`);
  process.exit(1);
}
console.log(`No secrets found in ${files.length} tracked files.`);
