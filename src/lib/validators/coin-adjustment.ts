import { z } from "zod";

/** Enough for any real correction, and small enough that a key held down too long is caught. */
export const MAX_ADJUSTMENT = 100_000;
export const ADJUSTMENT_REASON_MIN = 5;
export const ADJUSTMENT_REASON_MAX = 300;

/** An admin's correction of a user's balance: positive adds coins, negative takes them away. */
export const coinAdjustmentSchema = z.strictObject({
  delta: z
    .number()
    .int()
    .min(-MAX_ADJUSTMENT)
    .max(MAX_ADJUSTMENT)
    .refine((n) => n !== 0, "must not be 0"),
  reason: z.string().trim().min(ADJUSTMENT_REASON_MIN).max(ADJUSTMENT_REASON_MAX).describe("The user reads it."),
  requestId: z.uuid().describe("Made once per correction. Sending the same one again changes nothing."),
});
