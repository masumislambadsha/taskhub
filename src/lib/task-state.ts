import type { TaskStatus } from "@/types";

/** A finished task was deleted, or its deadline passed: the coins for its open slots went back, so nothing about it can change. */
export function isFinished(task: { status: TaskStatus; escrowReleasedAt?: Date | string | null }): boolean {
  return task.status === "archived" || Boolean(task.escrowReleasedAt);
}
