# ADR 0007: The language is a cookie, not a URL prefix

Status: accepted

## Context

TaskHub needs Bangla and English (roadmap 5.1). With `next-intl` there are two
ways to carry the language: URL prefixes (`/en/...`, `/bn/...`) or a cookie.

## Decision

A cookie (`NEXT_LOCALE`), with no prefix. The language is chosen in this order:
the signed-in user's saved setting (`User.locale`, used when the browser has no
cookie yet), the cookie, the browser's `Accept-Language`, then English
(`src/i18n/config.ts`, `src/i18n/request.ts`). `POST /api/v1/locale` sets the
cookie and saves the setting. The switcher refreshes the route in place, so the
reader stays on the same page.

## Why

- Every existing link, the e2e tests, the OpenAPI docs and the security route
  list keep their paths. A prefix would touch all of them.
- Most of the app is behind a login and not indexed, so per-language URLs add
  little there.

## Costs

- A public page has one URL for both languages, so search engines see one
  language per URL (whichever the crawler's headers pick). If Bangla search
  traffic becomes a goal, public pages (landing, FAQ, blog) can move to prefixed
  URLs later without touching the app screens.
- Caching a public page in a CDN must vary on the cookie.
