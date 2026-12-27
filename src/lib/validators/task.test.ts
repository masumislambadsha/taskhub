import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import { TASK_VALIDATION } from "@/lib/use-task-text";
import { taskSchema } from "./task";

const task = {
  title: "Look at a page",
  details: "Open the page and write down what you see there.",
  submissionInfo: "Send a screenshot.",
  requiredWorkers: 5,
  payableAmount: 10,
  completionDate: "2026-12-31",
};
const messages = (overrides: object) => {
  const res = taskSchema.safeParse({ ...task, ...overrides });
  return res.success ? [] : res.error.issues.map((i) => i.message);
};

beforeEach(() => {
  // 11 in the morning of 24 December in Dhaka.
  vi.useFakeTimers({ now: new Date("2026-12-24T05:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the deadline of a task", () => {
  it("can be today, and takes work until midnight in Dhaka", () => {
    expect(taskSchema.parse({ ...task, completionDate: "2026-12-24" }).completionDate).toBe("2026-12-24T17:59:59.999Z");
    // Checking it a second time (the form, then the server) changes nothing.
    expect(taskSchema.parse({ ...task, completionDate: "2026-12-24T17:59:59.999Z" }).completionDate).toBe("2026-12-24T17:59:59.999Z");
  });

  it("cannot be a day that has passed in Dhaka, also when it is still that day elsewhere", () => {
    expect(messages({ completionDate: "2026-12-23" })).toEqual(["The deadline must be in the future"]);
    vi.setSystemTime(new Date("2026-12-24T18:30:00Z")); // half past midnight in Dhaka
    expect(messages({ completionDate: "2026-12-24" })).toEqual(["The deadline must be in the future"]);
    expect(messages({ completionDate: "2026-12-25" })).toEqual([]);
  });

  it("can be at most one year away, so a slip in the year is not a deadline", () => {
    expect(messages({ completionDate: "2027-12-24" })).toEqual([]);
    for (const completionDate of ["2027-12-25", "2072-12-24", "20277-01-01"]) expect(messages({ completionDate })).toEqual(["The deadline can be at most one year away"]);
  });

  it("must be a date", () => {
    for (const completionDate of ["soon", "2026-13-45", "next week"]) expect(messages({ completionDate })).toEqual(["Write the deadline as year-month-day: YYYY-MM-DD"]);
    expect(messages({ completionDate: "" })).toEqual(["Completion date is required"]);
    expect(messages({ completionDate: undefined })).toEqual(["Completion date is required"]);
  });
});

it("a mistake a buyer can make in the form or in a CSV has a text in both languages", () => {
  const mistakes = [
    { title: "abc" },
    { details: "short" },
    { submissionInfo: "short" },
    { imageUrl: "not a link" },
    { imageUrl: "javascript:alert(1)" },
    ...["requiredWorkers", "payableAmount", "minLevel", "minSeconds"].flatMap((field) => [NaN, -1, 1.5, 100_000].map((v) => ({ [field]: v }))),
    { devices: ["tv"] },
    { devices: ["mobile", "desktop", "mobile"] },
    ...["", "soon", "2001-01-01", "2099-01-01"].map((completionDate) => ({ completionDate })),
  ];
  const shown = [...new Set(mistakes.flatMap(messages))];
  expect(shown.length).toBeGreaterThan(12);
  expect(shown.filter((m) => !TASK_VALIDATION[m])).toEqual([]);
  expect(Object.values(TASK_VALIDATION).filter((key) => !(key in en.taskForm.validation))).toEqual([]);
});
