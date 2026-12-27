import { describe, expect, it } from "vitest";
import { deadlineEnd, lastDeadline, lastDhakaDays } from "./dhaka-day";

it("the last days end with today in Dhaka, also between midnight and 6 AM when it is still yesterday in UTC", () => {
  expect(lastDhakaDays(3, new Date("2026-12-31T17:59:59Z"))).toEqual(["2026-12-29", "2026-12-30", "2026-12-31"]);
  expect(lastDhakaDays(3, new Date("2026-12-31T18:00:00Z"))).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
});

it("the latest deadline is a year from today in Dhaka", () => {
  expect(lastDeadline(new Date("2026-12-24T17:59:59Z"))).toBe("2027-12-24");
  expect(lastDeadline(new Date("2026-12-24T18:00:00Z"))).toBe("2027-12-25");
});

describe("the end of a deadline", () => {
  it("a plain date lasts until midnight in Dhaka", () => {
    expect(deadlineEnd("2026-12-24")).toBe("2026-12-24T17:59:59.999Z");
    expect(deadlineEnd("2028-02-29")).toBe("2028-02-29T17:59:59.999Z");
  });

  it("a full timestamp stays as it is, and so does a text that is no date", () => {
    for (const v of ["2026-12-24T09:30:00.000Z", "2026-12-24T09:30:00+06:00", "2026-13-45", "24/12/2026", "soon", ""]) expect(deadlineEnd(v)).toBe(v);
  });
});
