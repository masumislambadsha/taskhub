/**
 * The fraud flags that say something about the person they are on: open or confirmed by an admin. A dismissed flag does
 * not count, and neither does the "original" side of a copied screenshot, whose owner is probably the one who was copied.
 */
export function countingFlags<T extends object>(where: T) {
  return {
    ...where,
    status: { $in: ["open", "confirmed"] as Array<"open" | "confirmed"> },
    "evidence.role": { $ne: "original" as const },
  };
}
