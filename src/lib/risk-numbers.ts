/**
 * The server writes the reasons of a risky withdrawal as fixed English sentences. The numbers in one, in order,
 * fill the same sentence in the reader's language (`adminWithdrawals.risk.*`, with {a}, {b}, {c}, {d}).
 */
export function riskNumbers(message: string): Record<string, number> {
  return Object.fromEntries((message.match(/\d+/g) ?? []).map((v, i) => [String.fromCharCode(97 + i), Number(v)]));
}
