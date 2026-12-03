import { buildOpenApi } from "./build";

/** The spec as text, the same every time (so a diff shows only real changes). */
export function stableOpenApi(): string {
  return `${JSON.stringify(buildOpenApi(), null, 2)}\n`;
}
