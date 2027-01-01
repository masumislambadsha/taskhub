import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => void vi.useRealTimers());

// CI compares the committed documents with the code, so a value worked out from today's date breaks every build at New Year.
it("the API documents are the same in another year", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2031-07-01T12:00:00Z") });
  const { stableOpenApi } = await import("./stable");
  const { stableAdminOpenApi } = await import("./admin/build");
  expect(stableOpenApi()).toBe(readFileSync("docs/openapi.json", "utf8"));
  expect(stableAdminOpenApi()).toBe(readFileSync("docs/openapi-admin.json", "utf8"));
});
