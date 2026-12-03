import { describe, expect, it } from "vitest";
import { describeApiError } from "./error-codes";

const t = (k: string) => `T(${k})`;

describe("describeApiError", () => {
  it("translates codes, and older generic sentences through their codes", () => {
    expect(describeApiError(t, "INSUFFICIENT_COINS")).toBe("T(INSUFFICIENT_COINS)");
    expect(describeApiError(t, "Unauthorized")).toBe("T(UNAUTHORIZED)");
    expect(describeApiError(t, "Not found or not deletable")).toBe("T(NOT_FOUND)");
    expect(describeApiError(t, "Invalid JSON body.")).toBe("T(VALIDATION_FAILED)");
  });
  it("shows a route's own specific text as it is", () => {
    expect(describeApiError(t, "Current password is incorrect")).toBe("Current password is incorrect");
  });
  it("falls back on the HTTP status, then the generic message", () => {
    expect(describeApiError(t, undefined, 429)).toBe("T(RATE_LIMITED)");
    expect(describeApiError(t, "", 403)).toBe("T(FORBIDDEN)");
    expect(describeApiError(t, undefined, 500)).toBe("T(UNKNOWN)");
    expect(describeApiError(t, undefined)).toBe("T(UNKNOWN)");
  });
});
