# OWASP ZAP scan

**This is an automated scanner run (OWASP ZAP 2.17.1, baseline and API scans) against a local production build. It is not a human penetration test, it was not run against a deployed system, and a clean scan does not mean the application is secure.** Alerts below are what the tool printed; the triage (real or false positive, and why) is mine.

## What was run

- ZAP: the image `mirror.gcr.io/zaproxy/zap-stable` (the same image as `ghcr.io/zaproxy/zaproxy:stable`, digest `sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c`), version 2.17.1 as printed in the report. Docker Hub is rate-limited here and the GitHub release download is blocked, so the image came through the `mirror.gcr.io` mirror. The Docker daemon was started by hand (`dockerd --iptables=false --ip-masq=false`) and the containers ran with `--network host` so they reach the app on `localhost`.
- Target: the same local production stack as the Lighthouse runs (`npx tsx scripts/measure-stack.ts`: production build, in-memory MongoDB with demo data, realtime server, `http://localhost:3600`, no TLS, no reverse proxy, no Redis).
- Baseline (passive) scan: `docker run --rm --network host -v <dir>:/zap/wrk:rw mirror.gcr.io/zaproxy/zap-stable zap-baseline.py -t http://localhost:3600 -J baseline.json -w baseline.md -r baseline.html -m 3` (spider for up to 3 minutes, then the passive rules).
- API scan: `... zap-api-scan.py -t openapi.json -f openapi -O http://localhost:3600 -J api.json -w api.md -r api.html -T 10` with a copy of `docs/openapi.json` (83 paths). This one is an **active** scan (it sends attack payloads), against a throw-away in-memory database.
- Both scans ran twice: once on the build as it was (first run, the findings), and once after the fixes (last run). The first fix pass and the second differ because each run revealed more; every fix is listed below. The last baseline run is of the build before the last two edits (the form attribute on six more forms and the task-list parameter checks), which only change what the API scan sees; the last API scan is of the final build.
- Machine at the start of each run (`nproc`; `free -m`; `/proc/loadavg`), 4 CPUs and 16,087 MB in every case: first baseline 1,254 MB used, load average 0.58 1.45 1.08; first API scan 1,224 MB used, 0.74 1.34 1.07; last baseline 1,329 MB used, 1.07 1.44 1.12; last API scan 1,514 MB used, 2.04 1.77 1.32 (a build had just finished). The machine was shared with nothing else, and the results are not timing-sensitive.

## Alert lists, verbatim from the ZAP output

The tables come from the JSON reports (the Count column is the number of instances ZAP stored for that alert; the "Summary lines" print what ZAP showed on the console, where the counts of an alert can differ because ZAP groups the CSP and the cross-domain rules under one plugin).

#### Baseline scan, first run (before any fix)

| Plugin | Alert | Risk (confidence) | Count |
|---|---|---|---|
| 10055 | CSP: Wildcard Directive | Medium (High) | 4 |
| 10055 | CSP: style-src unsafe-inline | Medium (High) | 4 |
| 10055 | CSP: Notices | Low (High) | 4 |
| 10037 | Server Leaks Information via "X-Powered-By" HTTP Response Header Field(s) | Low (Medium) | 5 |
| 10111 | Authentication Request Identified | Informational (High) | 1 |
| 10024 | Information Disclosure - Sensitive Information in URL | Informational (Medium) | 5 |
| 10109 | Modern Web Application | Informational (Medium) | 5 |
| 10112 | Session Management Response Identified | Informational (Medium) | 11 |

Summary lines of the ZAP output, verbatim:

```
WARN-NEW: Information Disclosure - Sensitive Information in URL [10024] x 5
WARN-NEW: Server Leaks Information via "X-Powered-By" HTTP Response Header Field(s) [10037] x 5
WARN-NEW: CSP: Wildcard Directive [10055] x 12
WARN-NEW: Modern Web Application [10109] x 5
WARN-NEW: Authentication Request Identified [10111] x 1
WARN-NEW: Session Management Response Identified [10112] x 11
FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 6	WARN-INPROG: 0	INFO: 0	IGNORE: 0	PASS: 56
```

#### Baseline scan, last run (after the fixes)

| Plugin | Alert | Risk (confidence) | Count |
|---|---|---|---|
| 10202 | Absence of Anti-CSRF Tokens | Medium (Low) | 5 |
| 10055 | CSP: Wildcard Directive | Medium (High) | 4 |
| 10055 | CSP: style-src unsafe-inline | Medium (High) | 4 |
| 10055 | CSP: Notices | Low (High) | 4 |
| 10111 | Authentication Request Identified | Informational (High) | 1 |
| 10112 | Session Management Response Identified | Informational (Medium) | 11 |

Summary lines of the ZAP output, verbatim:

```
WARN-NEW: CSP: Wildcard Directive [10055] x 12
WARN-NEW: Authentication Request Identified [10111] x 1
WARN-NEW: Session Management Response Identified [10112] x 11
WARN-NEW: Absence of Anti-CSRF Tokens [10202] x 5
FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 4	WARN-INPROG: 0	INFO: 0	IGNORE: 0	PASS: 58
```

#### API scan, first run (before any fix)

| Plugin | Alert | Risk (confidence) | Count |
|---|---|---|---|
| 40018 | SQL Injection | High (Low) | 2 |
| 10098 | Cross-Domain Misconfiguration | Medium (Medium) | 5 |
| 100000 | A Server Error response code was returned by the server | Low (High) | 1 |
| 10010 | Cookie No HttpOnly Flag | Low (Medium) | 1 |
| 100001 | Unexpected Content-Type was returned | Low (High) | 76 |
| 100000 | A Client Error response code was returned by the server | Informational (High) | 275 |
| 10111 | Authentication Request Identified | Informational (High) | 1 |
| 10112 | Session Management Response Identified | Informational (Medium) | 12 |

Summary lines of the ZAP output, verbatim:

```
WARN-NEW: A Server Error response code was returned by the server [100000] x 1
WARN-NEW: Unexpected Content-Type was returned [100001] x 76
WARN-NEW: Cookie No HttpOnly Flag [10010] x 1
WARN-NEW: Cross-Domain Misconfiguration [10098] x 12
WARN-NEW: SQL Injection [40018] x 2
FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 5	WARN-INPROG: 0	INFO: 0	IGNORE: 0	PASS: 111
```

#### API scan, last run (after the fixes)

| Plugin | Alert | Risk (confidence) | Count |
|---|---|---|---|
| 10098 | Cross-Domain Misconfiguration | Medium (Medium) | 5 |
| 100001 | Unexpected Content-Type was returned | Low (High) | 76 |
| 100000 | A Client Error response code was returned by the server | Informational (High) | 275 |
| 10111 | Authentication Request Identified | Informational (High) | 1 |
| 10112 | Session Management Response Identified | Informational (Medium) | 12 |

Summary lines of the ZAP output, verbatim:

```
WARN-NEW: Unexpected Content-Type was returned [100001] x 76
WARN-NEW: Cross-Domain Misconfiguration [10098] x 12
FAIL-NEW: 0	FAIL-INPROG: 0	WARN-NEW: 2	WARN-INPROG: 0	INFO: 0	IGNORE: 0	PASS: 113
```

## Triage of every alert

### Baseline scan

| Alert | Verdict | Reason and action |
|---|---|---|
| CSP: Wildcard Directive (Medium) | Real, accepted | The policy sends `img-src ... https:` and `media-src ... https:`, which ZAP reads as a wildcard. It is on purpose: tasks and proofs show pictures from any HTTPS host the user links. Narrowing it to an allow-list would break those links. Left, and already described in `docs/security.md`. |
| CSP: style-src unsafe-inline (Medium) | Real, known | `style-src 'self' 'unsafe-inline'` stays because React `style=` attributes and the UI libraries need it. Scripts are protected with a nonce and `strict-dynamic`. This is the "style-src still permissive" limit in ROADMAP 4.6. Left. |
| CSP: Notices (Low) | False positive / informational | The only notice is that `report-uri` is deprecated in favour of `report-to`. Both are sent on purpose, because some browsers only know `report-uri`. |
| Server Leaks Information via "X-Powered-By" (Low) | Real, **fixed** | The header said `X-Powered-By: Next.js` on every response. `poweredByHeader: false` in `next.config.ts`; checked on the rebuilt app (the header is gone) and by a test. Gone from the last run. |
| Information Disclosure - Sensitive Information in URL (Informational) | Real (low), **fixed** | ZAP's spider submitted the forms with GET because none had a `method`, and the URL got `email=...&password=...` (login, register) and the message text (support, contact). With a form that is submitted before the page's script has loaded, or with script off, a browser does the same, which would put the password in the history, the server logs and the `Referer`. All forms with a password or personal text, and the others that submit through script, now have `method="post"` (the script handlers stop the default submit as before). A test checks the files. Gone from the last run. |
| Modern Web Application (Informational) | Informational, gone | ZAP saw a link without a real `href` (the dead `<a href="#">` social icon in the footer, also a Lighthouse finding). It is no longer a link. |
| Authentication Request Identified (Informational) | Informational | ZAP recognised the login form. Not a weakness. |
| Session Management Response Identified (Informational) | Informational | The `th_device` device cookie (it is `HttpOnly; Secure; SameSite=Lax`). Not a weakness. |
| Absence of Anti-CSRF Tokens (Medium, confidence Low) | False positive, appeared because of the fix above | Reported on the five forms that now say `method="post"` (before, ZAP did not treat the GET forms as state changing). These forms are submitted by script as JSON to `/api/v1/...` (or the Auth.js credentials endpoint); a form POST to the page itself is answered with the same page and does nothing. State-changing API calls use the session cookie, and CORS is limited to known origins without `Access-Control-Allow-Credentials` (`src/lib/cors.ts`). The cookie flags of the session cookie itself are set by Auth.js and were not separately inspected in this scan. Left; ZAP's rule looks for a token field in the HTML, which this design does not use. |

The baseline also passed 58 other rules in the last run (for example anti-clickjacking, `X-Content-Type-Options`, HSTS present, cookie flags, information leaks in comments, application error disclosure). The `robots.txt` and `sitemap.xml` requests ZAP makes both answered 404 (no alert; see `docs/lighthouse.md`).

### API scan

| Alert | Verdict | Reason and action |
|---|---|---|
| SQL Injection (High, confidence Low), 2 instances | One real bug that is not SQL, one false positive; **fixed** | This application has no SQL database (MongoDB). (1) `GET /api/v1/tasks?search='(`: the search text was used as a regular expression, so ZAP's `'(` was an invalid pattern and the route answered 500 (and a crafted pattern could be slow). The text is now escaped and matches literally. (2) `POST /api/v1/auth/register` with a changed `email`: the response ZAP compared was a 429 from the rate limiter, the evidence field was empty. False positive. Gone from the last run. |
| A Server Error response code was returned (Low), 1 instance | Real, **fixed** | Each run found one more way to make the task list answer 500: `search='(` (invalid regex), then `sort=sort AND 1=1 --` (Mongoose rejects a sort key it cannot use), then `search=%00` (a NUL byte is not allowed in a MongoDB regex). Fixes in `src/app/api/v1/tasks/route.ts`: search text escaped and control characters dropped, `sort` limited to `createdAt`, `payableAmount`, `completionDate`, `title`, `requiredWorkers` (optionally with a leading `-`, anything else uses the default `-createdAt`), and `page`, `limit` and `minPayout` that are not numbers fall back to their defaults (a page is at most 100 tasks). Tests in `src/lib/zap-fixes.test.ts`. None in the last run. |
| Cookie No HttpOnly Flag (Low), 1 instance | Real (low), **fixed** | The `NEXT_LOCALE` language cookie set by `POST /api/v1/locale`. Nothing in the browser code reads it (only the server does), so it is now `HttpOnly`, and `Secure` in production. Test included. |
| Cross-Domain Misconfiguration (Medium), 12 instances in the console list | False positive (by design) | `Access-Control-Allow-Origin: *` on `/api/mcp`, `/api/health`, `/api/health/ready` and the other open paths. These are the paths on purpose open to any origin (`OPEN_CORS_PATHS` in `src/lib/cors.ts`: health probes, OpenAPI, MCP, the external API); `Access-Control-Allow-Credentials` is never sent, so cookies are not exposed, and `/api/mcp` answers 401 without a token. Every other path only allows the configured origins. Left. |
| Unexpected Content-Type was returned (Low), 76 instances | False positive | ZAP probes paths that do not exist (`/metadata/instance`, `/openstack/latest/meta_data.json`, `/api/actuator/health`, random numbers) and gets the HTML 404 page, plus a few real routes that return a file or problem document and not JSON (`GET /api/v1/tasks/bulk` is the CSV template download). Not an API operation returning the wrong type. Left. |
| A Client Error response code was returned (Informational), 275 | Informational | The scan was unauthenticated, so most calls got 401 or 404, and the rate limiter answered 429 to part of the rest. Expected. |
| Authentication Request Identified, Session Management Response Identified (Informational) | Informational | As above. |

## What this scan did not cover

- **No signed-in scan.** Both scans ran without a session, so every route behind sign-in, the roles, the ledger routes and the admin routes were only seen as 401 or 403. The rate limiter (429) also stopped part of the active scan on the public write routes.
- Plain HTTP on `localhost`: nothing about TLS, HSTS in practice, `Secure` cookies over a real connection, or the Nginx and Docker deployment was tested. The headers are the ones `next start` sends, without a reverse proxy.
- The baseline scan is passive: it reads responses and does not attack. The API scan is active but limited to the operations in `docs/openapi.json` with ZAP's generated values (`page=page`), 10 minutes at most, and not to the realtime (Socket.io) server, the MCP tools, the worker or the mobile app.
- Findings of a scanner have to be read: the three "real" server errors above were found over three runs, so a fourth run with other generated values might find more. Passing is not proof.

## Reproduce

```
# the Docker daemon may need starting: nohup dockerd --iptables=false --ip-masq=false > dockerd.log 2>&1 &
docker pull mirror.gcr.io/zaproxy/zap-stable
npx tsx scripts/measure-stack.ts        # in another terminal, wait for READY
mkdir out && chmod 777 out && cp docs/openapi.json out/
docker run --rm --network host -v $PWD/out:/zap/wrk:rw mirror.gcr.io/zaproxy/zap-stable zap-baseline.py -t http://localhost:3600 -J baseline.json -w baseline.md -r baseline.html -m 3
docker run --rm --network host -v $PWD/out:/zap/wrk:rw mirror.gcr.io/zaproxy/zap-stable zap-api-scan.py -t openapi.json -f openapi -O http://localhost:3600 -J api.json -w api.md -r api.html -T 10
```

Both scripts exit with 2 when there are warnings; that is the normal result here.
