import { z } from "zod";

/**
 * A URL a person typed or a client sent, which the app later shows as a link or a picture to someone else.
 * `z.string().url()` alone accepts any scheme (`javascript:`, `data:`, `file:`), so a worker could plant a
 * script URL in a proof link that a buyer or admin then clicks. Only http and https are allowed.
 */
export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export const httpUrl = (message = "Invalid URL") => z.string().max(2000).url(message).refine(isHttpUrl, message);
