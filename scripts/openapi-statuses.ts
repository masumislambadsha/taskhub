/**
 * `npm run openapi:statuses`: rewrites src/lib/openapi/route-statuses.ts, the error statuses of every documented
 * operation, from the route sources (see src/lib/openapi/statuses.ts). With `--print` it only prints the table, with
 * the computed statuses that need a hand-reviewed entry, to review before writing.
 * Run `npm run openapi:write` afterwards, because the OpenAPI document lists these statuses.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { OPERATIONS } from "../src/lib/openapi/registry";
import { scanOperation } from "../src/lib/openapi/scan-statuses";
import { expectedErrorStatuses } from "../src/lib/openapi/statuses";

const rows: Array<[string, number[]]> = [];
for (const key of Object.keys(OPERATIONS).sort()) {
  const scan = scanOperation(key, (f) => readFileSync(f, "utf8"));
  const op = OPERATIONS[key];
  const statuses = expectedErrorStatuses(key, scan, !!op.body || !!op.upload);
  rows.push([key, statuses]);
  if (process.argv.includes("--print")) console.log(`${key}  ${scan.statuses.join(",") || "-"}${scan.dynamic.length ? `   COMPUTED: ${scan.dynamic.join(" | ")}` : ""}`);
}

if (!process.argv.includes("--print")) {
  const body = rows.map(([k, s]) => `  ${JSON.stringify(k)}: [${s.join(", ")}],`).join("\n");
  writeFileSync(
    "src/lib/openapi/route-statuses.ts",
    `// Written by \`npm run openapi:statuses\` (scripts/openapi-statuses.ts); do not edit by hand. A test fails when it is out of date.
// The error statuses each documented operation can answer with, read from its route source. See statuses.ts.
export const ROUTE_STATUSES: Readonly<Record<string, readonly number[]>> = {
${body}
};
`,
  );
  console.log(`Wrote src/lib/openapi/route-statuses.ts (${rows.length} operations)`);
}
