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

Read with care (this is the first round; the second round is below):

- **Mobile performance is the weak spot and is not fixed.** The landing page scores 74 on mobile with a total blocking time of 1,119 ms and the median hides a large spread (76, 74 and 53 in the three runs). The task detail page and both dashboards have a mobile LCP of about 6 s (the LCP element is rendered 0.5 to 0.65 s after the response in the trace, so most of the 5.8 to 6.1 s is Lighthouse's slow-4G simulation of CSS and script that block the first paint: Lighthouse lists 570 to 710 ms of render-blocking CSS and 124 to 152 KiB of unused JavaScript on these pages). Desktop is 94 to 100 except the signed-in worker dashboard.
- **The worker dashboard shifted its layout** when this table was made (CLS 0.924 on mobile). #131 fixed that with skeleton heights (CLS 0.000 in the before/after runs in the next section); the first tables above are from before it.
- The 3 runs are not independent samples of a production service: the same Chromium, the same warm server, and a database with 6 tasks. Page weight and TTFB (about 30 to 40 ms) are those of a toy data set. The task-list page in particular would be slower with real data.

## Second round: layout shift, mobile LCP and TBT (branch `perf/mobile-and-seo`)

**Every number in this section: lab data, shared 4-vCPU sandbox VM, Lighthouse 13.8.0, median of 3, local production build.** Same pages, presets, stack script (`scripts/measure-stack.ts`, a fresh build and a fresh in-memory database), command and per-run `x-real-ip` header as above; 54 runs, one at a time, nothing else running. A run that failed with `NO_NAVSTART` was retried and not counted. Machine at the start of the series: `nproc` 4; `free -m` 16,087 MB total, 1,002 used, 13,617 free, 15,084 available; load average 0.57 0.67 0.31; at the end 2.35 1.74 0.99. "Before" is the table in "Results" above (measured on the earlier commit, same method); I did not re-measure the old commit for every page, only landing mobile (see below).

### What shifted, and what was done

- **Layout shift (the cause).** A Chromium `layout-shift` observer (Playwright, 4x CPU throttle and slow-4G emulation) showed that the worker dashboard's four cards (trust level, recommended tasks, badges, referral) are client components that fetch after hydration and `return null` until the data arrives, so the stat grid and the charts below jumped down by the cards' full height (584 + 118 + 524 + 276 px on a 412 px wide phone). The buyer dashboard has the same pattern with the referral card. Fix: each card now renders a placeholder (`src/components/shared/CardPlaceholder.tsx`) with the measured min-height of the loaded card while its queries are pending. Measured with the same observer after the fix: worker mobile 0.501 to 0.000, worker desktop 0.239 to 0.002, buyer mobile 0.251 to 0.001, buyer desktop 0.103 to 0.001. Not covered: a worker who is not yet approved sees the verification banner appear above the content (it is fetched too); and a card that loads with no data (for example no recommended tasks) collapses its reserved space.
- **Mobile LCP of `/tasks/<id>`: cause found.** The LCP element is a text paragraph, not an image. `src/app/loading.tsx` and `tasks/loading.tsx` made two nested Suspense boundaries; the page content is revealed by React's streaming script after the spinner has been painted, which puts the LCP timestamp after the script downloads, and Lighthouse's simulation then charges all of that script to the LCP (5.8 s for an observed 0.48 s). When the page's data is ready in the first flush the spinner is never painted and LCP equals FCP (1.0 to 1.1 s, score 94 to 97). It depends on a race between the database and the first flush, so the 3 runs are bimodal (below). Changes: the task list moved into a route group (`tasks/(list)/`, URLs unchanged) so `/tasks/<id>` has one boundary, and the page's session, translations and locale lookups run together.
- **Scripts.** `gsap`, `ScrollTrigger` and `lenis` (about 150 KB of the 1.4 MB first-load JavaScript of every route, even `/login`) were imported by the root provider for smooth scrolling. They are now loaded with a dynamic `import()` when the browser is idle (`src/components/SmoothScroll.tsx`); smooth scrolling still starts, a moment later.
- **Dashboards.** The worker and buyer dashboards ran three groups of MongoDB queries one after another; they now start together.

### Results after (median of 3)

#### mobile

| Page | Performance, before to after | LCP | CLS | TBT | Performance, the 3 runs |
|---|---|---|---|---|---|
| `/` | 74 to **44** | 1.2 s to **7.7 s** | 0.000 to **0.000** | 1119 ms to **4162 ms** | 43, 44, 86 |
| `/tasks` | 83 to **88** | 1.1 s to **1.1 s** | 0.000 to **0.000** | 655 ms to **479 ms** | 88, 88, 91 |
| `/tasks/<id>` | 70 to **70** | 5.8 s to **5.8 s** | 0.000 to **0.000** | 406 ms to **388 ms** | 75, 69, 70 |
| `/login` | 97 to **98** | 1.6 s to **1.6 s** | 0.000 to **0.000** | 154 ms to **152 ms** | 99, 97, 98 |
| `/register` | 93 to **99** | 0.9 s to **1.1 s** | 0.000 to **0.000** | 327 ms to **106 ms** | 99, 99, 100 |
| `/how-it-works` | 97 to **97** | 1.2 s to **1.2 s** | 0.000 to **0.000** | 174 ms to **184 ms** | 99, 96, 97 |
| `/faq` | 89 to **96** | 1.1 s to **1.1 s** | 0.000 to **0.000** | 447 ms to **215 ms** | 96, 95, 97 |
| `/worker/dashboard (signed in)` | 39 to **68** | 6.1 s to **5.8 s** | 0.924 to **0.000** | 561 ms to **434 ms** | 65, 68, 68 |
| `/buyer/dashboard (signed in)` | 65 to **74** | 6.1 s to **5.7 s** | 0.000 to **0.001** | 490 ms to **253 ms** | 74, 74, 70 |

#### desktop

| Page | Performance, before to after | LCP | CLS | TBT | Performance, the 3 runs |
|---|---|---|---|---|---|
| `/` | 97 to **100** | 1.2 s to **0.3 s** | 0.002 to **0.002** | 96 ms to **53 ms** | 100, 100, 100 |
| `/tasks` | 100 to **100** | 0.4 s to **0.4 s** | 0.000 to **0.000** | 25 ms to **15 ms** | 100, 100, 87 |
| `/tasks/<id>` | 100 to **98** | 0.4 s to **1.2 s** | 0.000 to **0.000** | 6 ms to **6 ms** | 98, 98, 98 |
| `/login` | 100 to **100** | 0.2 s to **0.3 s** | 0.000 to **0.000** | 14 ms to **7 ms** | 100, 100, 100 |
| `/register` | 100 to **100** | 0.4 s to **0.4 s** | 0.000 to **0.000** | 14 ms to **3 ms** | 100, 100, 100 |
| `/how-it-works` | 100 to **100** | 0.4 s to **0.4 s** | 0.000 to **0.000** | 5 ms to **4 ms** | 100, 98, 100 |
| `/faq` | 100 to **100** | 0.4 s to **0.3 s** | 0.000 to **0.000** | 15 ms to **3 ms** | 100, 100, 100 |
| `/worker/dashboard (signed in)` | 76 to **97** | 1.3 s to **1.3 s** | 0.476 to **0.001** | 12 ms to **10 ms** | 97, 97, 97 |
| `/buyer/dashboard (signed in)` | 94 to **97** | 1.3 s to **1.3 s** | 0.105 to **0.001** | 32 ms to **9 ms** | 97, 97, 97 |


### Read with care

- **Layout shift is fixed on both dashboards**: worker 0.924 to 0.000 (mobile) and 0.476 to 0.001 (desktop), buyer desktop 0.105 to 0.001 (buyer mobile was 0.000 in the old table and is 0.001). Measured in this series.
- **Mobile LCP of `/tasks/<id>` is not reliably better.** The runs are bimodal (about 1.0 s with a score of 94 to 97 when the page is in the first flush, about 5.8 s with a score near 70 when it is not); the median of this series is on the bad side. The cause is above; the changes remove one source of the bad mode but not the race itself. I claim no improvement for the median.
- **The dashboards' mobile LCP is not improved** (5.7 to 5.8 s, was 6.1 s; within noise, see below).
- **Other mobile pages** moved by a few points in both directions (for example `/faq` 89 to 96, `/register` 93 to 99, `/tasks` TBT 655 ms to 479 ms); the 3 runs of one page differ by up to 4 points, so most of this is noise and I do not attribute it to a change.
- **SEO is 63 on the two signed-in dashboards now (it was 100).** That is the new `robots.txt`: Lighthouse's `is-crawlable` audit fails because `/worker` and `/buyer` are disallowed on purpose. The public pages stay at 100. Accessibility (96 or 100) and best practices (100) are unchanged.
- The landing page's mobile median is dominated by a bimodal mode I could not explain; see the last section.


### Tried and did not help, or left

- **Moving `src/app/loading.tsx` into the `(public)` and `(auth)` groups** (so dashboards would have one boundary, not two): it made the public pages' mobile LCP worse (0.5 s on `/`, `/tasks` and `/how-it-works` in a first series) and did not change the dashboards. Reverted before the series reported here.
- **Dashboard LCP (about 5.7 to 5.9 s on mobile) is not fixed.** The LCP element is text inside the trust card, which is fetched by the browser after hydration; as long as the largest text on the page arrives from a client-side request after the first paint, Lighthouse's simulation charges the whole script download to it. The remedy would be to render that card (and the other three) on the server with the data, a larger change that I did not make.
- **Landing page TBT** (`/`, mobile): GSAP animations and the hydration of a large page remain; I did not change the landing page. In this series its median is 44 because two of three runs hit a mode with a single 4.1 s simulated long task (runs 43, 44, 86; TBT 4,162 ms median). I tried to find out whether I had caused it: with the old `SmoothScroll` back the mode was still there (2 of 6 runs); on a build of `origin/main` 5 of 6 runs were 80 to 83 and one 66, with no 4 s mode; in real Chromium with 4x CPU throttle 10 loads showed no such long task and no hydration error. I could not explain it at the time; it is explained, and shown not to come from this branch, in "Landing regression investigation" below.
- **Not changed:** the realtime socket client (about 43 KB, imported by the call overlay in the root layout), `CountUp`/framer-motion (small), the `NextIntlClientProvider` that sends all messages to every page.

## Landing regression investigation

**Every number in this section: lab data, shared 4-vCPU sandbox VM, Lighthouse 13.8.0, N runs per variant as stated, local production build, mobile preset with default (simulated) throttling, page `/`, one run at a time, interleaved between variants (A, B, A, B, ...), nothing else running.** Each variant is its own production build served by its own `scripts/measure-stack.ts` stack (ports 3600, 3610, 3620), all idle between runs; the load average (1 minute) at the start of each run is in the saved per-run files and ranged 0.4 to 3.6 (Lighthouse itself raises it). A run that failed (`NO_NAVSTART` or similar) was not retried and is not counted, so some variants have 10 or 11 runs.

Question: did PR #131 (188f929) make the landing page's mobile result worse (reported: median 44, TBT 4,162 ms, LCP 7.7 s, against 74 before)?

### Answer

1. **No, not measurably.** The slow mode (score 43 to 45, TBT 3.7 to 4.9 s, LCP 7.5 to 8.0 s, one main-thread task of 1.8 to 2.2 s observed, charged as about 4 s by the simulation) also happens on the commit before #131 (12eb190). Pooled over five series: **12eb190 hit it in 18 of 59 runs (31%), 188f929 in 14 of 34 (41%)**; Fisher exact test p = 0.37, so the two rates cannot be told apart with this much data. The first series alone looked like a regression (3 of 12 against 8 of 12, p = 0.10); the later series did not repeat it (before #131 against with #131: 2 of 12 against 3 of 11, then 4 of 11 against 3 of 11). The earlier note that 5 of 6 runs on the old main had no slow mode was a sample too small to show a 30% rate.
2. **Cause, with evidence.** In the slow mode the landing page's `useGsapAnimations` effect runs while the page content is still inside a `display: none` wrapper. The page is async (it awaits translations and a database query), so under the root `loading.tsx` React sends the spinner first and streams the content into a hidden element that a small script reveals later; when hydration finishes before the reveal, the effect finds its targets but they have no layout box. For each such target GSAP reads its transform, finds an element with no layout box and moves it to `document.documentElement` and back to measure it (code in `gsap` `_parseTransform`: `a.offsetParent || a.getBoundingClientRect().width` false, then `docElement.appendChild(a)`). Moving a node after `<body>` changes `body:last-child`, which invalidates the style of the whole subtree (about 670 elements), so every one of the 98 moves costs a full style recalculation. Numbers from Chrome traces of the same stack: slow mode 646 `UpdateLayoutTree` events totalling 1,198 to 1,478 ms (2.0 ms each, 667 to 714 elements) inside one task of 1,708 to 2,078 ms, whose call stack is `E` in the React chunk calling GSAP `init`; normal mode 189 events, 88 to 106 ms (0.5 ms each, 1 to 4 elements) in a task of 207 to 278 ms. In Playwright (412 px wide, 1.75 DPR, touch, no throttle; about 100 loads of the unfixed build) with `Node.prototype.appendChild` wrapped, every load that logged a long task (several, 1.1 to 1.3 s without tracing) also logged 98 moves of elements to `<html>` (`hero-visual`, `hero-title`, `hero-sub`, ...) and every load without one logged 0, and at the first move the element's ancestors included a `DIV` with `display: none` between `<body>` and `<main>`. At that moment the document held two `hero-title` elements, one rendered and one hidden.
3. **What I tried that was not the cause.** The `:root:has(...)` rule from the modal styles (the trace says "Affected by :has()" on `<html>`): removing it from the built CSS left the slow mode in 3 of 11 runs, and a Chrome trace of a slow load with the rule removed still showed 646 recalculations. The lazy GSAP and Lenis import of #131: the slow task is in the landing page's own effect, not in `SmoothScroll`, and the mode occurs on the commit before. Caching the top-workers query in memory (to make the page less likely to suspend): the other mode (below) still occurred in 2 of 12 runs, so I dropped it. Sitemap and robots: irrelevant (not on the page's path).

### The fix (`src/hooks/useGsapAnimations.ts`)

The animations are now built only once every `hero-title` in the document has a layout box (`offsetParent !== null`), checked once per animation frame for at most about 5 s, after which they are built anyway. No feature was removed and nothing about the dashboards changed (the CLS fix from the second round is untouched).

### Results (12 runs each, interleaved A, B, C; a variant has fewer rows where a run failed)

Final series, three variants interleaved: 12eb190 (before #131), 188f929 (main with #131) and the fix on top of 188f929.

| Variant | Runs | Score median (min to max) | TBT median (min to max) | Runs with a 4 s mode (TBT over 3 s) | Runs with the LCP 5.8 s mode | Longest main-thread task, runs over 1 s |
|---|---|---|---|---|---|---|
| 12eb190, before #131 | 11 | 82 (43 to 89) | 673 ms (448 to 4,755) | 4 | 1 (LCP 4.5 s) | 4 |
| 188f929, main with #131 | 11 | 84 (44 to 90) | 606 ms (372 to 4,063) | 3 | 0 | 3 |
| fix on 188f929 | 12 | 86 (69 to 89) | 420 ms (256 to 523) | **0** | 5 (scores 69 to 72) | **0** |

Other series, same method (before #131 / main with #131 or the fix): first series 12 each, 12eb190 3 slow runs and 188f929 8 (score medians 83 and 44); second series (188f929 with the `:has()` rule removed from the CSS) 12eb190 2 of 12 and 188f929 3 of 11; the fix alone against 12eb190, two series of 12 each: 12eb190 7 of 12 and 2 of 12 slow, the fix 0 of 12 and 0 of 12 (score medians 85 and 86.5 against 44.5 and 82.5; the second of these two also carried the in-memory cache that I then dropped).

Pooled, the fix (this code, 24 runs: the first fix series and the final three-variant series) had **0 of 24 runs in the 4 s mode**, against 18 of 59 on 12eb190 and 14 of 34 on 188f929. Its score minimum is 68 and its median 85 to 86. The spread of the fixed build is not zero: see the next section.

### What is not fixed

- **A second mode remains, with LCP 5.8 s and a score of 68 to 73** (TBT 250 to 350 ms, no long task). It is the spinner-then-reveal case: first paint at about 1.0 to 1.7 s, the hero text only revealed after the page scripts are loaded, which Lighthouse's simulation charges to LCP. It happens in 2 of 12, 2 of 12 and 5 of 12 fixed runs (9 of 36, 25%; the last series was the noisiest, load average up to 3.6), against 1 of 93 unfixed runs outside the 4 s mode, which is 32 of 93 (34%). I read this as the same late reveal with the 1.9 s task removed (the 4 s mode's LCP of 7.7 s is the 5.8 s plus that task), but I did not verify that run by run. So the fix turns "44" into "about 70" on the runs where the content arrives late, and does not remove the race. What would remove it is rendering the landing page in the first flush (no suspending await under `loading.tsx`); I did not find which await decides the race, and moving `loading.tsx` into route groups made public pages worse in the second round.
- Real Chromium with 4x CPU throttle and a real network were not measured; the Playwright runs (about 100 loads) had no throttle. The traces were taken on this VM only.

### Commands

```
git worktree add --detach ../old 12eb190      # and one for 188f929, the fix on a branch from it; cp -al node_modules into each
MEASURE_WEB_PORT=3600 MEASURE_SOCKET_PORT=3601 MEASURE_OUT=measure-out/stack.json E2E_CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome npx tsx scripts/measure-stack.ts   # in each worktree, other ports for the others
# per run, alternating the variants, header {"x-real-ip": "10.50.<run>.<port>"} so the rate limiter never trips:
CHROME_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome lighthouse http://localhost:3600/ --output=json --quiet \
  --chrome-flags='--headless --no-sandbox' --extra-headers=headers.json
# columns: categories.performance.score, audits total-blocking-time, largest-contentful-paint, main-thread-tasks (longest duration), long-tasks, bootup-time, lcp-breakdown-insight
# trace of a slow run: the same command with -G (saves latest-run/trace.json); find the longest RunTask, then its UpdateLayoutTree children
# Playwright: Node.prototype.appendChild wrapped to count calls with this === document.documentElement
```

## Dashboard cards rendered on the server (before and after)

The cards above the fold on `/worker/dashboard` (level, recommended tasks, badges, invite) and `/buyer/dashboard` (invite) used to be client components that fetched `/api/v1/...` after hydration. They are now async server components, each inside its own `Suspense` whose fallback is the same `CardPlaceholder` with the same min-heights as before (#131), so CLS stays at 0. The API routes still exist and call the same functions (`src/lib/dashboard-cards.ts`). Auth is the page's own session check, the locale comes from `getLocale()` (the next-intl cookie), and only the copy button and the impression/click logging stay client code. A card whose query throws is left out instead of failing the page.

**Method:** Lighthouse 13.8.0, mobile preset (simulated slow 4G, 4x CPU), performance category only, signed in as the demo worker / buyer, two local production builds side by side (`origin/main` on port 3700 and this branch on 3800, each with its own in-memory MongoDB and demo data), **8 runs per variant per page**, one run at a time, interleaved (base/var order swapped on every other round), a new `x-real-ip` per run. Lab data on a shared 4-vCPU VM; no CDN, no real network. Three variant runs of the buyer page failed (no trace) and were retried; no base run failed. Not run in Bangla and not run with a large data set.

| Page | Variant | Performance (median, range) | LCP simulated (median, range) | LCP observed in the trace (median) | CLS | TBT (median, range) |
|---|---|---|---|---|---|---|
| worker | before | 60 (55 to 71) | 5.81 s (5.75 to 6.26) | 0.93 s | 0.000 | 756 ms (305 to 1040) |
| worker | after | 72 (55 to 77) | 5.52 s (1.23 to 5.68) | 0.54 s | 0.000 | 469 ms (198 to 1264) |
| buyer | before | 60 (52 to 75) | 5.72 s (5.63 to 5.92) | 0.93 s | 0.000 to 0.001 | 743 ms (213 to 1459) |
| buyer | after | 86 (65 to 99) | 1.46 s (1.07 to 5.55) | 0.30 s | 0.000 to 0.001 | 503 ms (105 to 720) |

How to read it honestly:

- The LCP element moved from "text that appears after the API calls" to "text in the first HTML" (it is the level card's list on the worker page and the invite card's text on the buyer page). The unthrottled LCP in the trace fell on both pages (worker 0.93 to 0.54 s, buyer 0.93 to 0.30 s).
- The **simulated** LCP, which is the number the score uses, is **bimodal** after the change: on the buyer page 7 of 8 runs are 1.07 to 1.78 s and 1 is 5.55 s; on the worker page 7 of 8 runs are 5.41 to 5.68 s and 1 is 1.23 s. The page is the same in all of them, so this is Lighthouse's simulation including or leaving out the render-blocking CSS and script in its estimate, not a change in what the server sends. The worker page therefore only improved by about 0.3 s (5 %) in the simulated LCP in the typical run; the large simulated gain is on the buyer page. The 5.5 s that remains on the worker page is the same CSS and JavaScript cost described above, which this change does not touch.
- TBT ranges overlap widely between the variants (the same Chromium is noisy); do not read the TBT medians as a gain.
- The server now does the card queries before the HTML is complete (the document download took 61 to 168 ms on the worker page after, against 41 to 71 ms before). That is the cost of moving the work from the browser to the server; with a real database and a real network it would be larger and was not measured.

## Mobile LCP: why it flips between 1.2 s and 5.5 s, and the CSS split (branch `perf/lcp-critical-path`)

**Every number in this section: lab data, shared 4-vCPU sandbox VM (other agents were using it; load average 1 minute at the start of the final series 0.96, at its end 1.34; of the other series, the first started at 3.8 and one at 2.1), Lighthouse 13.8.0 from npm, mobile preset with default simulated throttling, performance category only, local production builds (`scripts/measure-stack.ts`, in-memory MongoDB, demo data), variants served side by side from separate build directories on one database, interleaved (A, B, A, B, ...), one run at a time, a new `x-real-ip` per run.** Lab data only: no real network, no CDN, no real users.

### Where the 5.5 s comes from

Reading the Lighthouse trace with Lighthouse's own simulator code (`computed/metrics/largest-contentful-paint`) on a worker dashboard run (simulated LCP 5.50 s, observed in the trace 0.5 to 1.0 s):

- The simulated LCP graph contains **every script that finished downloading before the observed LCP time** (plus the document, CSS and fonts), and the simulation then downloads all of it over the 1.6 Mbit/s, 150 ms RTT slow-4G link and runs the CPU work at 4x. For the dashboard that is 35 requests: about 540 KB of gzipped script (1.47 MB uncompressed, 25 chunks in the HTML), 62 KB of CSS, 75 KB of fonts and the 53 KB document. The last script finishes at 5.3 s in the simulation, and the LCP is 5.5 s. Bandwidth, not parse time, is what the 5.5 s is made of.
- Scripts in this app finish downloading at about 0.4 to 0.5 s in the real trace. So whether the page scores 1.2 s or 5.5 s depends on one race: **is the observed LCP paint before or after the last script has arrived?** If the text is painted at 0.3 s the scripts are not in the graph (LCP 1.1 to 1.3 s, score 85+); if it is painted at 0.5 s they all are (LCP 5.0 to 5.9 s, score about 70). This is the bimodal behaviour documented above, and the reason the landing page has a 5.8 s mode in a quarter of the runs: in the same run set the landing page's observed LCP median is 0.27 to 0.32 s, close to the arrival time of the scripts.
- On the worker dashboard the observed LCP is always on the wrong side of the race, because the LCP element (the `<li>` in the level card) is revealed by React's streaming script after the fallback was painted, and that script waits 300 ms after the previous reveal (`setTimeout($RV, $RT + 300 - performance.now())` in the document's inline `$RC` function). Trace of an idle run: first paint and FCP 135 ms (the skeleton), the LCP candidate of 19,152 px at 426 ms. Removing the four inner `Suspense` boundaries of the dashboard and its `loading.tsx` did **not** change this (8 interleaved runs per variant: 4.87 s median, range 4.73 to 5.19, against 4.86 s, range 1.27 to 4.91): the root `src/app/loading.tsx` is still a boundary above every page, so the content is still revealed after a painted fallback. Getting the dashboard content into the first flush would need that boundary changed app-wide (moving it into route groups made public pages worse, see above); not done.
- What the 5.5 s is not made of (single diagnostic runs): with every `_next/static/chunks/*.js` request blocked the dashboard's simulated LCP is 2.9 s (so script is about 2.6 s of the 5.5 s, and 1.2 s of the rest is document, CSS and fonts), and with CSS blocked it is 1.27 s (a different LCP element, the sidebar).
- Inlining the CSS in the HTML (`experimental.inlineCss`, documented in `node_modules/next/dist/docs/.../inlineCss.md`) does not help: one run each, 5.51 s against 5.53 s on the dashboard, FCP 1.92 s against 1.71 s, and the gzipped document grew from 51 KB to 237 KB (the styles are sent twice, once in a `<style>` and once in the flight data). Not repeated 8 times, not shipped.

### What the render-blocking CSS was

The single stylesheet every page loaded was 541 KB (61 KB gzipped, 4,133 rules; Lighthouse "render blocking requests": 62 KB, 760 ms). 360 KB of it were component styles: `@import "@heroui/styles"` pulls in the styles of all HeroUI components, and the `daisyui` plugin adds its own. Only nine files render HeroUI components (`worker/tasks`, `submissions`, `withdrawals`, `buyer/tasks/new`, `[id]/edit`, `admin/users`, `admin/tasks`, and two admin filters), and no class in the app is a daisyUI class on purpose.

### The change

- `src/app/globals.css` no longer imports the HeroUI component styles. It imports the same files as the package's own `index.css` minus the two component files: base, theme variables, utilities, variants, `tw-animate-css`.
- New `src/app/heroui-components.css` holds the HeroUI component styles (`@reference "./globals.css"` for `@apply`, then the same two component imports in the same `components` layer). Each of the nine files that import `@heroui/react` also imports this CSS, so Next ships it only on the routes that use it. `src/lib/heroui-css.test.ts` fails if a file imports `@heroui/react` without it, or if `globals.css` takes the components or the daisyUI plugin back.
- daisyUI: twenty class names are both a daisyUI component and a HeroUI one (`label`, `input`, `menu`, `link`, `dropdown`, ...), and until now the daisyUI rule for each also applied to the HeroUI element with that class. For example the lighter text of the sort menu on `/worker/tasks` and the borderless search box there are daisyUI's `.label` and `.input` (my first version without it changed both, found by comparing screenshots). So the plugin is kept, restricted to those twenty names, in the HeroUI stylesheet: the pages look as before and no other page loads it. The package is still a dependency.
- Result: the stylesheet of a page without HeroUI components is 107 KB (18 KB gzipped, was 541 KB and 61 KB) plus 1.1 KB, and the nine pages load 414 KB (38 KB gzipped) in a second stylesheet. Same rules: the 7,957 declarations of the old stylesheet are all present in the two new ones (compared after normalising the layer nesting and the `var()` fallbacks Tailwind adds with `@reference`).
- Pixel comparison of the old and new build (Chromium, 390 and 1280 px wide, full page, 17 pages as worker, buyer and signed out, plus the first two open dropdowns and the focused first input on each page that has them): identical except three kinds of difference that are not CSS (the landing page's animated marquee and counters, the buyer dashboard's counting numbers, the task order on `/worker/tasks`, which changes with the data). The admin pages (the two `admin` files) were not in that comparison, only in the end-to-end run.

### Results (10 interleaved runs per variant, signed in as the demo worker for the dashboard; one base run of the landing page failed and is not counted, so n = 9)

| Page | Variant | Performance (median, range) | LCP simulated (median, range) | Runs with LCP over 4 s | TBT (median) |
|---|---|---|---|---|---|
| `/worker/dashboard` | before | 72 (67 to 75) | 5.62 s (5.52 to 5.82) | 10 of 10 | 329 ms |
| `/worker/dashboard` | after | 77 (73 to 86) | 4.89 s (1.07 to 4.99) | 9 of 10 (4.8 to 5.0 s; the tenth 1.07 s) | 323 ms |
| `/` | before | 77 (55 to 86) | 1.22 s (1.08 to 6.25) | 3 of 9 (5.8, 5.9, 6.3 s) | 686 ms |
| `/` | after | 83 (73 to 86) | 1.26 s (1.05 to 5.06) | 4 of 10 (5.0 to 5.1 s) | 554 ms |

An earlier series (8 runs per variant) with all component CSS removed from the stylesheet (an upper bound, with the pages that need it unstyled, not shipped) gave the same picture: dashboard LCP 5.59 s (5.51 to 5.68) before and 4.72 s after, 4 of 7 runs at 4.7 to 4.8 s and 3 at 1.0 to 1.3 s; landing 1 of 8 runs slow after (4.9 s) against 2 of 8 before.

Read with care:

- **The slow mode got about 0.7 to 0.9 s shorter** (dashboard median 5.62 to 4.89 s; the slow landing runs 5.8 to 6.3 s to 5.0 to 5.1 s), because 45 KB less CSS is 45 KB less in the simulated download and an earlier first paint. That is the one measured effect and it is a real reduction in bytes on every page (also the ones not measured here).
- **The race is not won.** The share of runs in the slow mode did not fall (landing 3 of 9 before, 4 of 10 after; dashboard 10 of 10 and 9 of 10); the sample is too small to say it changed in either direction. The medians of the landing page (1.22 s and 1.26 s) are the fast mode in both and say nothing about the slow one. The dashboard's score moved from 72 to 77, not to the 90s, and its simulated LCP stays near 5 s.
- TBT ranges overlap between the variants and I do not claim a change.
- What would win the race is fewer script bytes before the first paint (the biggest chunk is 120 KB gzipped: React DOM, the Next client and the Sentry SDK; then framer-motion, 45 KB, loaded by the dashboard shell; the socket client, 43 KB; the `NextIntlClientProvider` sends all messages, about 100 KB of text, to every page) or the dashboard's content in the first flush. Each is a larger change than this one and none was made or measured.

### Commands

```
# worktree with node_modules (npm ci) and server/node_modules (npm ci --prefix server), then:
MEASURE_WEB_PORT=3871 MEASURE_SOCKET_PORT=3872 MEASURE_OUT=out/stack.json E2E_CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome npx tsx scripts/measure-stack.ts
# a second build of a variant into another directory (a local, uncommitted `distDir: process.env.DIST_DIR` in next.config.ts),
# started with the same environment (MONGODB_URI etc. of the first stack) on another port; then, alternating the variants:
CHROME_PATH=... lighthouse http://localhost:3871/worker/dashboard --output=json --quiet --only-categories=performance \
  --chrome-flags='--headless --no-sandbox' --extra-headers=headers.json     # headers.json: Cookie from out/stack.json, x-real-ip per run
# to see what the simulated LCP contains: the same command with -G, then run lighthouse/core/computed/metrics/largest-contentful-paint.js
# on latest-run/trace.json and devtoolslog.json and print optimisticEstimate.nodeTimings
```

## Fewer script bytes before the first paint (branch `perf/defer-scripts`)

**Every number in this section: lab data, shared 4-vCPU sandbox VM (load average 2 to 3 during the runs, partly my own Lighthouse runs), Lighthouse 13.8.0 from npm, mobile preset with default simulated throttling, performance category only, local production builds of `origin/main` (`a318549`) and of this branch, built with a throwaway `NEXT_PUBLIC_SENTRY_DSN` (`http://k@127.0.0.1:9/1`, nothing listens there) so the Sentry SDK is really shipped, as it is with a DSN in production; same in-memory database and demo data (`scripts/measure-stack.ts`), variants served side by side from separate build directories, interleaved (base, A, B, C, then reversed on the next round), one run at a time, a new `x-real-ip` per run.** Lab data only.

The previous section ended with "what would win the race is fewer script bytes before the first paint". These are the changes, each in its own build so that a step that did not help could be dropped:

- **A: three lazy loads.** (1) The socket.io client (43 KB gzipped) is a dynamic import in `src/hooks/useSocket.ts`: it is fetched when the page has loaded and the browser is idle (at once on the chat page, which needs it; `getRealtimeSocket` is now async and `callStore.receive` gets the socket from the call overlay). (2) Sentry (about 45 KB gzipped of the first chunk): `src/instrumentation-client.ts` imports the SDK dynamically through `src/lib/sentry-lazy.ts`, which keeps uncaught errors and unhandled rejections with two small listeners until the SDK is there (idle after load, or at once at the first error), then sends them through it; `error.tsx` and `global-error.tsx` use `captureLazily`; `onRouterTransitionStart` is forwarded once the SDK has loaded. (3) framer-motion: `<LazyMotion features={domAnimation}>` in `Providers` with the `m` component instead of `motion` in the sidebar, navbar, dashboard shell, spinner and counters; the animation features are their own chunk. `animate`, `useInView`, `AnimatePresence` stay in the first chunks (the saving there is about 5 KB, not the 45 KB I hoped for).
- **B: zod out of the first chunk.** `instrumentation-client.ts` set `z.config({ jitless: true })` through `import { z } from "zod"`, which put the whole schema library (31 KB gzipped) into every page. It now imports `config` from `zod/v4/core` (the same module instance, so the setting still applies; the CSP test for `securitypolicyviolation` stays the guard).
- **C: i18n namespaces by route group.** `src/i18n/scopes.ts` lists the namespaces only one group uses (admin, public, buyer: 41 of the 78); the root layout sends the rest, and the layout of each group adds its own through `src/components/ScopedMessages.tsx` (a client provider that merges with the outer messages, same locale and time zone). `src/i18n/scopes.test.ts` fails if client code outside a scope's folders reads one of its namespaces, if a namespace is in two scopes or none, or if a group layout stops adding its scope. Worker pages and shared components keep everything they use in the root.

### What changed in bytes (gzipped, from the HTML of the page signed in as the demo worker)

| | scripts in the HTML | document |
|---|---|---|
| `/worker/dashboard` base | 471 KB (25 files) | 50.4 KB |
| A | 382 KB | 50.4 KB |
| B | 356 KB | 50.4 KB |
| C | about 356 KB | 31.4 KB (buyer dashboard 47.2 to 31.2 KB, `/` 60.5 to 52.5 KB) |

### Results (10 interleaved runs per variant for B and C; A and its twin of base: 8; worker dashboard signed in, landing signed out)

| Page | Variant | Performance (median, range) | LCP simulated (median, range) | Runs with LCP over 3 s | TBT (median) |
|---|---|---|---|---|---|
| `/worker/dashboard` | base | 70 (63 to 93) | 5.48 s (1.40 to 5.53) | 7 of 9 | 418 ms |
| | B (A + zod) | 74 (63 to 93) | 4.54 s (0.98 to 5.02) | 6 of 10 | 454 ms |
| | C (B + messages) | 77 (64 to 91) | 4.42 s (0.83 to 4.76) | 7 of 10 | 451 ms |
| `/` | base | 78 (54 to 84) | 1.40 s (1.03 to 6.02) | 4 of 10 | 921 ms |
| | B | 78 (66 to 81) | 1.26 s (1.03 to 5.79) | 2 of 10 | 875 ms |
| | C | 72 (59 to 86) | 3.05 s (1.05 to 5.71) | 5 of 10 | 842 ms |

The two modes separately (all runs of the A, B, C series pooled with the base runs of the same series):

| Page | Variant | slow mode (runs, median, range) | fast mode (runs, median, range) |
|---|---|---|---|
| `/worker/dashboard` | base | 13, 5.48 s (5.38 to 5.55) | 4, 1.41 s (1.40 to 1.42) |
| | A | 5, 4.60 s (4.45 to 5.04) | 3, 1.04 s (1.02 to 1.41) |
| | B | 12, 4.67 s (4.45 to 5.02) | 6, 1.01 s (0.98 to 1.41) |
| | C | 7, 4.44 s (4.41 to 4.76) | 3, 0.87 s (0.83 to 1.26) |
| `/` | base | 5, 5.75 s (5.73 to 6.02) | 13, 1.40 s (1.03 to 1.43) |
| | A | 2, 4.88 s (4.77 to 4.98) | 6, 1.11 s (1.03 to 1.44) |
| | B | 4, 5.27 s (4.69 to 5.83) | 14, 1.13 s (1.01 to 1.41) |
| | C | 5, 4.76 s (4.69 to 5.71) | 5, 1.41 s (1.05 to 1.41) |

Read with care:

- **What is real:** 115 KB less script (and 19 KB less document on the worker dashboard) before the first paint, and in the slow mode the simulated LCP of the dashboard is about 1 s shorter (5.48 to 4.44 s) and the landing page's about 1 s shorter (5.75 to 4.76 s), as bytes in the simulated download predict. The fast mode is about 0.4 s shorter on the dashboard (1.41 to 0.87 s, with 3 to 6 runs per cell).
- **What is not:** the race is still not won. The share of runs in the slow mode did not fall on the dashboard (7 of 9 before, 7 of 10 after); on the landing page it went 4 of 10, 2 of 10, 5 of 10 for base, B and C, which is the noise of a bimodal measure with 10 runs, not a trend in either direction (the landing medians, 1.40 / 1.26 / 3.05 s, mostly say which mode the middle run fell in). The score of the dashboard moved from a median of 70 to 77, not to the 90s. TBT did not improve (the idle loading of Sentry and the socket client runs inside the measured window; ranges overlap).
- Sentry's pageload transaction now starts when the SDK has loaded (idle after `load`), not at the top of the page: errors are still caught from the first moment (the kept ones are sent once it loads), but pageload timings in Sentry are less exact than before. That is the trade for the 45 KB; tell me if it is not wanted and drop `src/lib/sentry-lazy.ts`.
- With no DSN configured at build time the old build already shipped the SDK in the first chunk (the static import in `error.tsx`); the new build does not ship it at all in that case.

### Commands

```
# worktree of origin/main with `npm ci` (and `npm ci --prefix server`); NEXT_PUBLIC_SENTRY_DSN=http://k@127.0.0.1:9/1 for every build
MEASURE_WEB_PORT=3871 MEASURE_SOCKET_PORT=3872 MEASURE_OUT=out/stack.json npx tsx scripts/measure-stack.ts   # base, builds and serves
# the branch: the same environment as the stack (MONGODB_URI etc.), a local, uncommitted `distDir: process.env.DIST_DIR` in next.config.ts,
# DIST_DIR=.next-B next build; DIST_DIR=.next-B next start -p 3874 (one build directory per variant)
# per run, alternating the variants: lighthouse http://localhost:<port><page> --output=json --quiet --only-categories=performance \
#   --chrome-flags='--headless --no-sandbox' --extra-headers=headers.json     # Cookie from out/stack.json, x-real-ip per run
```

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
- Mobile LCP: the cause, and the part of it that was fixed (the CSS), are in "Mobile LCP: why it flips between 1.2 s and 5.5 s" above; what remains is script bytes and the streaming reveal. Mobile performance as described above (blocking time, render-blocking CSS, unused JavaScript, LCP about 6 s on the task detail page and the dashboards, which Lighthouse measures with simulated slow 4G) and the layout shift of the worker dashboard. Not chased: the fixes (code splitting, inlining critical CSS, skeleton heights) are not low-risk one-liners and this task was to measure, not to tune the score.
- Best practices and SEO are 100 on every page measured. There was no `robots.txt` or `sitemap.xml` when this was first measured; both exist now (second round below).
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
