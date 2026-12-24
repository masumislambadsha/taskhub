import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import iconMap from "./iconMap";

/** Pictures of the confirmation dialogs (SweetAlert), which has its own. */
const DIALOG = ["question", "warning", "error", "success"];

/** Cards name their picture (`icon: "savings"`). A name that is not in the map shows the same plain picture everywhere. */
describe("iconMap", () => {
  it("has a picture for every name used in the code", () => {
    const missing = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."))
      .flatMap((file) => [...readFileSync(path.join("src", file), "utf8").matchAll(/\bicon: "([a-z_]+)"/g)].map((m) => ({ file, name: m[1] })))
      .filter(({ name }) => !(name in iconMap) && !DIALOG.includes(name));
    expect(missing).toEqual([]);
  });
});
