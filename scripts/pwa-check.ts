/**
 * `npx tsx scripts/pwa-check.ts http://localhost:3600`: Chromium's own installability checks.
 *
 * Lighthouse 12 and later no longer has a PWA category, so this asks Chromium directly (Chrome DevTools
 * Protocol): `Page.getInstallabilityErrors` (the same checks that decide whether the install button is
 * offered), `Page.getAppManifest` (parsed manifest and its warnings), and whether the service worker takes
 * control and every manifest icon answers 200 with an image. Prints one JSON object; exit code 1 if there are
 * installability errors or a failed icon. Needs Chromium for Playwright (E2E_CHROMIUM=/path to use another).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

async function main() {
  const base = process.argv[2] ?? "http://localhost:3600";
  // A persistent profile: a normal Playwright context counts as incognito, and Chromium then reports "in-incognito".
  const profile = mkdtempSync(join(tmpdir(), "pwa-check-"));
  const context = await chromium.launchPersistentContext(profile, {
    ...(process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {}),
    extraHTTPHeaders: { "x-real-ip": "10.50.0.1" },
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const cdp = await context.newCDPSession(page);
  await page.goto(base, { waitUntil: "networkidle" });
  const sw = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return { supported: false };
    const reg = await navigator.serviceWorker.ready;
    return { supported: true, scope: reg.scope, active: !!reg.active, scriptURL: reg.active?.scriptURL };
  });
  const manifest = await cdp.send("Page.getAppManifest");
  const installability = await cdp.send("Page.getInstallabilityErrors");
  const parsed = manifest.data ? JSON.parse(manifest.data) : null;
  const icons: Array<{ src: string; sizes?: string; purpose?: string; status: number; type: string | null }> = [];
  for (const icon of (parsed?.icons ?? []) as Array<{ src: string; sizes?: string; purpose?: string }>) {
    const res = await page.request.get(new URL(icon.src, manifest.url).toString());
    icons.push({ ...icon, status: res.status(), type: res.headers()["content-type"] ?? null });
  }
  const result = {
    manifestUrl: manifest.url,
    manifestErrors: manifest.errors,
    name: parsed?.name,
    display: parsed?.display,
    start_url: parsed?.start_url,
    theme_color: parsed?.theme_color,
    icons,
    installabilityErrors: installability.installabilityErrors,
    serviceWorker: sw,
  };
  console.log(JSON.stringify(result, null, 2));
  await context.close();
  rmSync(profile, { recursive: true, force: true });
  process.exit(result.installabilityErrors.length > 0 || icons.some((i) => i.status !== 200 || !i.type?.startsWith("image/")) || !parsed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(2);
});
