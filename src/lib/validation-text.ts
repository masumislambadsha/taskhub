/**
 * The shared Zod schemas (`src/lib/validators/auth.ts`, `withdrawal.ts`) carry English sentences. Forms show them
 * through this table, which maps each sentence to a message in `validation.*` of messages/{en,bn}.json. A sentence
 * that is not in the table (a default Zod message, for example) is shown as it is.
 */
export const VALIDATION_KEYS: Record<string, string> = {
  "Invalid email": "invalidEmail",
  "Password must be at least 6 characters": "passwordMin",
  "Name must be at least 2 characters": "nameMin",
  "Passwords do not match": "passwordMismatch",
  "Minimum 200 coins required": "minCoins",
  "Select a payment method": "needMethod",
  "Account number is required": "needAccount",
  "Enter the 11-digit mobile number of the account": "walletNumber",
};

export function validationText(t: (key: string) => string, message?: string): string | undefined {
  const key = message ? VALIDATION_KEYS[message] : undefined;
  return key ? t(key) : message;
}
