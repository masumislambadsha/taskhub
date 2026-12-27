/** The short number of the withdrawal, payment or task a coin movement belongs to, as it stands on those pages; null when there is none. `t` reads `coinActivity`. */
export function coinReference(
  item: { withdrawalId?: string; paymentId?: string; taskId?: string },
  t: (key: string, values: { id: string }) => string,
): string | null {
  const id = item.withdrawalId ?? item.paymentId ?? item.taskId;
  if (!id) return null;
  return t(item.withdrawalId ? "refWithdrawal" : item.paymentId ? "refPayment" : "refTask", { id: id.slice(-6).toUpperCase() });
}
