# Lighthouse measurements

**Every number on this page is: lab data, shared 4-vCPU sandbox VM, Lighthouse 13.8.0, median of 3, local production build, no CDN.** Nothing here is field data (no real users, no CrUX), nothing was measured on the target VPS or over a real network, and the "mobile" runs use Lighthouse's default simulated throttling (slow 4G, 4x CPU slowdown), which is much harsher than the machine itself. No performance target from the ROADMAP is claimed as met by this page.

## What was run

- Tool: `lighthouse@13.8.0` from npm (`npm i lighthouse@13.8.0` in a scratch folder, not a project dependency), driving the pre-installed Chromium (HeadlessChrome 153, `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome`) with `--chrome-flags='--headless --no-sandbox'`.
- Target: a local production build (`next build`, `next start`, `NODE_ENV=production`) with an in-memory MongoDB replica set, the demo data (`seedDemo`, the same code as `npm run demo:seed`) and the realtime server, all started by `npx tsx scripts/measure-stack.ts` (new; it also signs in as the demo worker and buyer in Chromium and writes their session cookies and a task id to `measure-out/stack.json`, which is git-ignored). No CDN, no reverse proxy, no HTTP/2, no compression beyond what `next start` does.
- Pages: `/`, `/tasks`, `/tasks/<id>` (a demo task), `/login`, `/register`, `/how-it-works`, `/faq`, and the signed-in `/worker/dashboard` and `/buyer/dashboard` (the session cookie was passed to Lighthouse with `--extra-headers`, a JSON file with a `Cookie` and an `x-real-ip` header so the app's rate limiter sees a different address per run).
- Presets: mobile (the Lighthouse default) and `--preset=desktop`. 3 runs each, one at a time, nothing else running on the machine. A run that failed (`NO_NAVSTART`, Chromium lost the trace) is retried and never counted; the median of the 3 good runs is reported. All four categories (performance, accessibility, best practices, SEO) in every run. The first run of a freshly started server is slower than the next ones (landing page, mobile: 51 before the fixes, then 78 and 82); the median absorbs it.
- Command for one page: `node lighthouse.js http://localhost:3600/ --output=json --quiet --chrome-flags='--headless --no-sandbox' --extra-headers=headers.json [--preset=desktop]` with `CHROME_PATH` set to the Chromium above. The loop that ran all 54 runs and the median script were throw-away files outside the repository; the table below was produced from the 54 JSON reports.
- Machine at the start of each series (`nproc`; `free -m`; `/proc/loadavg`):
  - before the fixes (series "base"): 4 CPUs; 16,087 MB total, 1,227 used, 9,529 free, 14,860 available; load average 1.29 0.93 0.40
  - the series reported below (series "final"): 4 CPUs; 16,087 MB total, 1,353 used, 13,183 free, 14,734 available; load average **2.90** 1.25 0.47 (the production build and the installability check had just finished, so the one-minute figure at the start was high; at the end of the series it was 1.26 1.51 1.02)

The reported series was measured on the build before the last small changes (a `method="post"` attribute on six more forms and validation of the task-list query parameters). Neither changes what the audited pages render, but strictly the numbers are for that earlier commit.

## Results (median of 3)

LCP, CLS and TBT are Lighthouse's lab values (LCP in seconds, CLS unitless, TBT in milliseconds). The last column is the accessibility score of the first series, before the fixes below (for `/how-it-works` on desktop that median is of 2 runs, because one of the 3 failed with `NO_NAVSTART`).

### mobile

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT | Accessibility before the fixes |
|---|---|---|---|---|---|---|---|---|
| `/` | 74 | 96 | 100 | 100 | 1.2 s | 0.000 | 1119 ms | 90, SEO 90 |
| `/tasks` | 83 | 100 | 100 | 100 | 1.1 s | 0.000 | 655 ms | 91 |
| `/tasks/<id>` | 70 | 100 | 100 | 100 | 5.8 s | 0.000 | 406 ms | 91 |
| `/login` | 97 | 100 | 100 | 100 | 1.6 s | 0.000 | 154 ms | 94 |
| `/register` | 93 | 100 | 100 | 100 | 0.9 s | 0.000 | 327 ms | 94 |
| `/how-it-works` | 97 | 96 | 100 | 100 | 1.2 s | 0.000 | 174 ms | 91 |
| `/faq` | 89 | 100 | 100 | 100 | 1.1 s | 0.000 | 447 ms | 92 |
| `/worker/dashboard` (signed in) | 39 | 100 | 100 | 100 | 6.1 s | 0.924 | 561 ms | 89 |
| `/buyer/dashboard` (signed in) | 65 | 100 | 100 | 100 | 6.1 s | 0.000 | 490 ms | 96 |

### desktop

| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT | Accessibility before the fixes |
|---|---|---|---|---|---|---|---|---|
| `/` | 97 | 96 | 100 | 100 | 1.2 s | 0.002 | 96 ms | 90, SEO 90 |
| `/tasks` | 100 | 100 | 100 | 100 | 0.4 s | 0.000 | 25 ms | 91 |
| `/tasks/<id>` | 100 | 100 | 100 | 100 | 0.4 s | 0.000 | 6 ms | 91 |
| `/login` | 100 | 100 | 100 | 100 | 0.2 s | 0.000 | 14 ms | 94 |
| `/register` | 100 | 100 | 100 | 100 | 0.4 s | 0.000 | 14 ms | 94 |
| `/how-it-works` | 100 | 96 | 100 | 100 | 0.4 s | 0.000 | 5 ms | 91 (median of 2) |
| `/faq` | 100 | 96 | 100 | 100 | 0.4 s | 0.000 | 15 ms | 92 |
| `/worker/dashboard` (signed in) | 76 | 100 | 100 | 100 | 1.3 s | 0.476 | 12 ms | 89 |
| `/buyer/dashboard` (signed in) | 94 | 100 | 100 | 100 | 1.3 s | 0.105 | 32 ms | 96 |

Read with care:

- **Mobile performance is the weak spot and is not fixed.** The landing page scores 74 on mobile with a total blocking time of 1,119 ms and the median hides a large spread (76, 74 and 53 in the three runs). The task detail page and both dashboards have a mobile LCP of about 6 s (the LCP element is rendered 0.5 to 0.65 s after the response in the trace, so most of the 5.8 to 6.1 s is Lighthouse's slow-4G simulation of CSS and script that block the first paint: Lighthouse lists 570 to 710 ms of render-blocking CSS and 124 to 152 KiB of unused JavaScript on these pages). Desktop is 94 to 100 except the signed-in worker dashboard.
- **The worker dashboard shifts its layout** (CLS 0.924 on mobile, 0.476 on desktop; the buyer dashboard 0.105 on desktop): content above the fold is inserted after the first paint when its data arrives. Not fixed (needs a loading skeleton with the final height, which is a design change, not a one-line fix).
- The 3 runs are not independent samples of a production service: the same Chromium, the same warm server, and a database with 6 tasks. Page weight and TTFB (about 30 to 40 ms) are those of a toy data set. The task-list page in particular would be slower with real data.

## PWA and installability

Lighthouse 12 and later removed the PWA category, and Lighthouse 13.8.0 has no installability audit (the only audits matching "manifest", "install" or "service worker" are `meta-viewport` and `viewport-insight`). So the installability check is Chromium's own: `npx tsx scripts/pwa-check.ts http://localhost:3600` (new) asks Chromium over the DevTools Protocol for `Page.getInstallabilityErrors` and `Page.getAppManifest`, checks that the service worker takes control, and fetches every manifest icon. It uses a persistent browser profile, because a normal Playwright context is incognito and Chromium then reports the error `in-incognito`. Result on the local production build (HTTP on `localhost`, which counts as a secure context):

- manifest `/manifest.webmanifest`: no parse errors; name `TaskHub`, `display: standalone`, `start_url: /`, `theme_color: #004030`
- icons: `/icons/icon-192.png` (192x192, any), `/icons/icon-512.png` (512x512, any) and `/icons/icon-maskable-512.png` (512x512, maskable), all answered 200 with `image/png`
- service worker: `/sw.js` active with scope `/`
- **installability errors: none** (`installabilityErrors: []`)

Not measured: an actual install on a phone or desktop, a push arriving with the tab closed, iOS, and a deployed HTTPS origin (the check ran on `localhost`).

## Findings fixed

Before the fixes the accessibility score was 89 to 96 (90 on the landing page, which also scored 90 on SEO) and these audits failed. All fixes are small and the tests are in `src/lib/contrast-tokens.test.ts` and `src/lib/zap-fixes.test.ts`.

| Audit | Where | Fix |
|---|---|---|
| `color-contrast` (the largest group: up to 56 elements on one page) | every page | The brand colour `secondary` (`#4a9782`, 3.5:1 on white) is now `#33725f` (5.7:1 on white, 5.4:1 on the cream background, 5.7:1 for white text on it). Text in `text-primary/40` to `/60` (2.2 to 3.7:1) is now `/70` (4.9:1), `text-white/40` to `/60` on the dark sections is `/70`, `text-slate-400` is `-500`, and the green, amber, red and blue 600 and 700 text with opacity is a darker solid colour. Because the darker secondary is too dark on the dark brand sections, there is a new light token `--color-mint` (`#6fd1b4`, 6+:1 on the dark green) for the badges and links there. A test computes the contrast of these tokens and fails if the low-contrast opacity classes come back. About 90 files changed, all of them class names and the two tokens. |
| `link-name` | footer | The social link was `<a href="#">` with only an icon: it went nowhere and had no name. It is now a decorative `aria-hidden` badge, not a link. |
| `heading-order` | landing page, footer, task cards | `h4` after `h2` became `h3`; the task titles on `/tasks` (under the page `h1`) became `h2`. |
| `landmark-one-main` | `/login`, `/register` | The auth layout wrapped the form in a `div`; it is now `main`. |
| `definition-list`, `dlitem` | worker dashboard (trust score card) | `dt` and `dd` were nested two levels deep inside the list; they now sit directly in the grouping `div`. |
| `link-text` (SEO) | landing page | A link read just "Learn More". It now reads "Learn more about TaskHub" (and in Bangla). The landing page SEO score went from 90 to 100. |

## Findings left

- `color-contrast`, 2 elements: the large decorative step numbers on `/how-it-works` (`text-primary/10`, 1.2:1, meant as a watermark) and the faded partner names in the landing page marquee (2.2:1). Both are decoration, not content, and making them readable would change the design; accessibility is 96 on those pages instead of 100.
- Mobile performance as described above (blocking time, render-blocking CSS, unused JavaScript, LCP about 6 s on the task detail page and the dashboards, which Lighthouse measures with simulated slow 4G) and the layout shift of the worker dashboard. Not chased: the fixes (code splitting, inlining critical CSS, skeleton heights) are not low-risk one-liners and this task was to measure, not to tune the score.
- Best practices and SEO are 100 on every page measured. There is no `robots.txt` or `sitemap.xml` (both answer 404, which Lighthouse accepts, and the OWASP ZAP baseline scan listed it); that is a content decision and is not done.
- Not measured: the admin pages, the other worker and buyer pages, any page in Bangla, the pages with a real data set, and anything on a real network or CDN.

## Reproduce

```
npm ci
npm i --prefix /some/scratch/dir lighthouse@13.8.0
E2E_CHROMIUM=/path/to/chromium npx tsx scripts/measure-stack.ts      # builds, seeds, starts, writes measure-out/stack.json, runs until killed
CHROME_PATH=/path/to/chromium /some/scratch/dir/node_modules/.bin/lighthouse http://localhost:3600/ \
  --output=json --output-path=out.json --quiet --chrome-flags='--headless --no-sandbox' --extra-headers=headers.json [--preset=desktop]
E2E_CHROMIUM=/path/to/chromium npx tsx scripts/pwa-check.ts http://localhost:3600
```

`headers.json` is `{"x-real-ip": "10.40.1.1"}`, plus `"Cookie"` with the value from `measure-out/stack.json` for the signed-in pages. Stop the stack with `kill` on the PID of the `tsx` process (it stops its children).
