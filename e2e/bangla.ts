import type { Page } from "@playwright/test";
import { db } from "./helpers";

/** Names, file formats and codes that are written the same way in Bangla, and the payout number an admin copies into the payment app. */
const SAME_IN_BANGLA = /AM\b|PM\b|\b01\d{9}\b|XX XXXX XXX|TaskHub|Stripe|bKash|SSLCommerz|CSV|JSON|URL|HTTPS|UTC|USD|PIN|OTP|SMS|API|QR|PDF|JPEG|PNG|WebP|GIF|GitHub|Claude( Code)?|MCP|FAQ|Next\.js|NextAuth(\.js)?|TypeScript|MongoDB|Tailwind CSS|TLS|HMAC-SHA-256|th_device|httpOnly|SameSite|Secure|Lax|AI_[A-Z_]+|ai_usage|withdrawal|WDR-[0-9A-F]+|#[0-9A-F]{6}\b/g;

/** The names, titles and messages people wrote, those of the other tests too: people write in the language they like. */
export async function writtenByPeople(): Promise<string[]> {
  const fields: [collection: string, field: string][] = [
    ["users", "name"],
    ["tasks", "title"],
    ["tasks", "details"],
    ["tasks", "submissionInfo"],
    ["submissions", "details"],
    ["disputes", "workerStatement"],
    ["disputes", "buyerStatement"],
    ["support_tickets", "message"],
    ["messages", "content"],
    ["worker_applications", "skillsNote"],
    ["audit_logs", "reason"],
  ];
  const data = await db();
  const values = (await Promise.all(fields.map(([collection, field]) => data.collection(collection).distinct(field)))).flat();
  // The longest first, so that a name inside a longer text does not break that text apart.
  return values.map((v) => String(v ?? "").replace(/\s+/g, " ").trim()).filter((v) => v.length > 2).sort((x, y) => y.length - x.length);
}

/**
 * What a page still shows, or reads out, in English letters or English digits. `lang="en"` marks text that is English
 * on purpose, and `written` is what people wrote themselves (see `writtenByPeople`).
 */
export async function notBangla(page: Page, written: string[] = []): Promise<string[]> {
  const texts = await page.evaluate(() => {
    const out: string[] = [];
    const skipped = (el: Element | null) => !el || !!el.closest("script, style, noscript, template, [lang=en], nextjs-portal");
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!skipped(n.parentElement)) out.push(n.textContent ?? "");
    for (const el of document.querySelectorAll("[aria-label], [title], [alt]")) {
      if (!skipped(el)) for (const a of ["aria-label", "title", "alt"]) out.push(el.getAttribute(a) ?? "");
    }
    // A number field only takes English digits, so only the words of a placeholder are checked.
    for (const el of document.querySelectorAll("[placeholder]")) if (!skipped(el)) out.push((el.getAttribute("placeholder") ?? "").replace(/[0-9]/g, ""));
    return out.map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  });
  return [...new Set(texts)].filter((s) => {
    // Addresses, and the calendar's sentence for screen readers, which the library does not have in Bangla.
    if (/@|https?:|^Selected Date:/.test(s)) return false;
    const ours = written.reduce((rest, text) => rest.replaceAll(text, ""), s);
    return /[A-Za-z]{2,}|[0-9]/.test(ours.replace(SAME_IN_BANGLA, ""));
  });
}
