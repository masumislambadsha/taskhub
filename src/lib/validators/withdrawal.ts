import { z } from "zod";
import { isMobileWallet, mobileNumber, OLD_PAYOUT_METHODS, PAYOUT_METHODS } from "@/lib/payout-methods";

export const withdrawalSchema = z
  .object({
    coinRequested: z.number().int().min(200, "Minimum 200 coins required"),
    paymentSystem: z.enum([...PAYOUT_METHODS, ...OLD_PAYOUT_METHODS], { message: "Select a payment method" }),
    accountNumber: z.string().min(3, "Account number is required").max(100),
  })
  .refine((d) => !isMobileWallet(d.paymentSystem) || mobileNumber(d.accountNumber) !== null, {
    path: ["accountNumber"],
    message: "Enter the 11-digit mobile number of the account",
  });

export type WithdrawalFormData = z.infer<typeof withdrawalSchema>;
