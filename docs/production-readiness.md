# Production readiness

An audit of the deployed site (https://shanerich5.github.io/stitcher/) as of `main` at `49b8d3a`
(December 2026). Each finding is ranked:

- **Blocker**: fix before calling the site production ready.
- **Should**: fix soon; the site works without it.
- **Nice**: worth doing when there's time.

Where a pull request fixes a finding, it's named. Where only the owner can act (repo, Pages or
Sentry settings, design calls), it's marked **Owner**.

## Summary

The original audit at `49b8d3a` recorded passing lint, 216 unit tests, the production build,
53 end-to-end tests, successful recent deploys, and no findings in the branch-history secret scan.
It identified a production dependency advisory that #65 addressed. #66 added CI checks and
Dependabot configuration, and #67 added page metadata and a minimal Content Security Policy.

On December 22, 2026, an audit of `main` at `dcf1db5` reported zero production advisories and
one high-severity advisory in the unchanged development dependency `parse5` 8.0.1
([GHSA-wp8c-jm64-5g84](https://github.com/advisories/GHSA-wp8c-jm64-5g84)).
Sentry project settings still require owner verification.

| # | Finding | Rank | Status |
| --- | --- | --- | --- |
| 1 | `npm audit`: 21 advisories, 2 in browser code (seroval via TanStack Router, semver) | Blocker | #65 |
| 2 | CI never runs lint | Should | #66 |
| 3 | No secret scanning in CI | Should | #66 |
| 4 | No dependency update automation | Should | #66; turning on security updates is **Owner** |
| 5 | Page head is Vite's template (title `stitcher`, no description or previews) | Should | #67 |
| 6 | No Content-Security-Policy | Should | Minimal meta policy in #67; fuller policy below needs hand testing |
| 7 | No `og:image` for link previews | Nice | **Owner** (design) |
| 8 | Sentry project settings back the privacy page's promise | Should | **Owner** to confirm |
| 9 | Deploy docs don't list the one-time setup | Should | README "Deploying" section, in the PR adding this doc |
| 10 | Deep links return HTTP 404 (GitHub Pages SPA fallback) | Nice | Known limitation |
| 11 | Photos load all at once; very large batches may strain phones | Nice | Open |
| 12 | No automated accessibility checks | Nice | Open |
| 13 | Actions pinned by tag, not commit SHA | Nice | Open |
| 14 | Open issues #44–#50 look shipped or parked | Nice | **Owner** to close or relabel |
| 15 | RMBG-1.4 is non-commercial only | Nice | Note for any future paid tier |

## Original audit checks

| Check | Result |
| --- | --- |
| `npm run lint` | Pass |
| `npm test` | 14 files, 216 tests pass |
| `npm run build` | Pass. Warns about chunks over 500 kB; all of them load lazily (see Performance) |
| `npm run test:e2e` | 53 pass (Chromium, about 9 minutes) |
| Deploy workflow on `main` | Green for the last 8 pushes |
| Test workflow on pull requests | Green on the last merged PRs |
| `npm audit` | 21 advisories (2 critical, 7 high), including 2 in production dependencies |
| gitleaks 8.30.0 over every branch's history | No findings in the scanned branch history |

## Findings

### 1. Dependency advisories (Blocker, fixed in #65)

`npm audit --omit=dev` found **seroval** (high: code injection and denial of service in its
deserializer), pulled in by `@tanstack/react-router`, and **semver** (moderate, ReDoS). The rest are
build and dev tools; the worst is **vite** (critical: a dev server exposed on the network can be
made to run code or serve files outside the project). That one matters for `npm run dev` on a
shared network, not for the deployed site.

`npm audit fix` without `--force` addressed the advisories reported when #65 was prepared, with changes confined to
`package-lock.json`. The current-main result is dated in the summary above. Never use `--force`: it can jump majors.

### 2–4. CI gaps (Should, fixed in #66)

- `test.yml` runs unit and end-to-end tests but not `npm run lint`, so a React Compiler rule
  violation could merge. #66 adds it.
- Nothing scanned for committed secrets. #66 adds a gitleaks job, pinned to v8.30.0 by version and
  SHA-256, over each pull request's commits. The Sentry DSN in `deploy.yml` is public by design;
  the `SENTRY_AUTH_TOKEN` is a repository secret and must stay one.
- There was no Dependabot config. #66 adds weekly, grouped npm and Actions updates.
  **Owner:** turn on Dependabot security updates (Settings, Code security).

The deploy workflow runs unit tests but not lint or the end-to-end suite; it relies on pull
requests having passed `test.yml`. That's fine while every change goes through a pull request. If
you push to `main` directly, consider requiring the Test workflow as a status check (branch
protection, **Owner**).

### 5–7. Search and link previews (Should, #67; image is Owner)

The title was `stitcher` with no description, so search results and shared links were blank. #67
adds a title, description, Open Graph and `twitter:card` tags, a canonical URL, `theme-color` and
a `<noscript>` message. **Owner:** an `og:image` needs a 1200×630 PNG; add it to `public/` and set
`og:image` (absolute URL) and `twitter:card` to `summary_large_image`.

Every route shares the one title. Per-tool titles (`Carousel · Stitcher`) would need TanStack
Router's `head` and `<HeadContent />`; nice to have.

### 6. Security headers on GitHub Pages (Should, partly in #67)

GitHub Pages serves HTTPS with HSTS but doesn't let a site set response headers. So:

- **Content-Security-Policy** can only be a `<meta http-equiv>` tag, which can't carry
  `frame-ancestors`, `report-uri` or `sandbox`. #67 ships the part that can't break anything:
  `object-src 'none'; base-uri 'self'`.
- A fuller policy that should fit what Stitcher loads today is below. It is **not** shipped,
  because the end-to-end tests don't download the models: try it by hand with Remove background,
  Choose subject and Nudge (face detection), on WebGPU and CPU, plus a crash report, before adding
  it.

  ```
  default-src 'self';
  script-src 'self' 'wasm-unsafe-eval' blob:;
  worker-src 'self' blob:;
  connect-src 'self' blob: data: https://huggingface.co https://*.hf.co https://cdn.jsdelivr.net
              https://storage.googleapis.com https://*.ingest.us.sentry.io;
  img-src 'self' blob: data:;
  media-src 'self' blob:;
  style-src 'self' 'unsafe-inline';
  font-src 'self';
  object-src 'none';
  base-uri 'self';
  form-action 'none'
  ```

- **Clickjacking** (`X-Frame-Options`, `frame-ancestors`) can't be set on Pages. The app has no
  accounts or one-click actions that matter, so the risk is low.
- If headers become necessary, put the site behind a host that sets them (Cloudflare Pages,
  Netlify, Vercel) or a proxy in front of Pages. Out of scope here.

### 8. Privacy and crash reports (Should, Owner to confirm)

The original audit reviewed the client-side crash reporting implementation.

- `toCrashReport` rebuilds outgoing events from the `CRASH_REPORT_FIELDS` allowlist and scrubs
  messages and stack frames for file names and `blob:`, `data:` and `file:` URLs.
- Sentry starts only in a build with a DSN and only while reports are on; turned off, it's never
  started. Default integrations, breadcrumbs, sessions, tracing and replay are off.
- Photos never leave the device: all decoding, cutouts, face detection and encoding run in the
  browser. The only network calls are the app's own files, the model downloads (Hugging Face,
  jsDelivr for the ONNX runtime per `architecture.md`, Google Cloud Storage for the face model), Sentry, and GitHub when
  you choose to report an issue.
- With an auth token, the build is configured to upload source maps to Sentry and remove them
  from `dist/`.

The audit did not verify the deployed Sentry project settings.
**Owner:** confirm on devcore-studios/stitcher that "Prevent storing of IP addresses" is on and the
advanced data scrubbing rule removing `$user.geo.**` exists.

### 9. Deployment docs (Should, fixed in the README)

The README said only that pushes to `main` deploy. It now has a "Deploying" section with the one-time setup (Pages source,
the `SENTRY_AUTH_TOKEN` secret, the Sentry settings) and how to roll back.

### 10. Deep links return 404 (Nice, known limitation)

GitHub Pages has no rewrites, so `/stitcher/carousel` is served from `404.html` (a copy of
`index.html`) with HTTP status 404. Browsers and link previews don't care; search engines won't
index the tool pages. Only the home page is indexed, which is fine for now. Fixing it means
pre-rendering a copy of `index.html` per route at build time (`dist/carousel/index.html`, and so
on), which is a small Vite plugin like the existing `githubPagesSpaFallback`.

### 11. Large files and unsupported browsers (Nice)

Handled well already:

- HEIC opens natively in Safari and is converted with `heic2any` (loaded on first use) elsewhere;
  a file that can't be converted is skipped with a message saying why, as are files that aren't
  images or won't decode.
- Video export checks for WebCodecs first and says which browsers have it.
- A deploy that replaces a lazy chunk shows a reload banner instead of breaking.

Open: `loadImageFiles` decodes every file at once. A batch of 30 or more 48 MP phone photos could
run a phone out of memory. Capping it at a few at a time is a small change in `load-image.ts`; it
needs testing on a real phone to see whether it helps. There's also no check for very old
browsers; they get a blank page (JavaScript off now gets the `<noscript>` line from #67).

### 12. Accessibility (Nice)

`lang="en"`, labelled controls, keyboard layer navigation with a live region, keyboard-operable
help, and phone layouts are all covered by the end-to-end tests. There are no automated checks
(axe). Adding `@axe-core/playwright` to a few specs would catch regressions; it's a new dev
dependency, so it's your call.

### 13. Supply chain (Nice)

Workflows use `actions/*@v4`-style tags. Pinning to commit SHAs (Dependabot keeps them current)
protects against a moved tag. Low risk for first-party `actions/*`.

### 14. Open issues and pull requests

No pull requests were open before this audit. Open issues:

- #44, #46, #47, #48 (Photo in Photo editor, windows, preview and export, tests and docs): the
  tool is live at `/pip` with tests. **Owner:** close what's done.
- #49, #50 (beat matching, Instagram audio alignment): parked with the other Stitcher extras in
  the master plan.
- #27, #28 (film looks in Collage and GIF, more prominent header actions): enhancements, not
  blocking.

### 15. Licensing (Nice)

Background removal uses BRIA's RMBG-1.4, licensed for non-commercial use only. That fits a free
site with no ads; ads or a paid tier would need a licence from BRIA or another model.

## Performance

The landing page loads about 300 kB of JavaScript (about 97 kB gzipped) and 71 kB of CSS. Each
tool is its own chunk (Carousel 416 kB, Photo in Photo 71 kB, GIF 44 kB, Collage 39 kB). The heavy
parts load only when first used: `heic2any` (1.35 MB), Transformers.js (539 kB), the face detector
(156 kB plus its wasm), the video encoder (206 kB) and JSZip (96 kB). The models download on first
use and the browser caches them. The build's "chunks over 500 kB" warning is about those lazy
chunks and can be ignored or silenced with `build.chunkSizeWarningLimit`.

## Only the owner can do

- Decide whether to enable Dependabot security updates or require the Test workflow before merging.
- Confirm the two Sentry privacy settings (finding 8), and that `SENTRY_AUTH_TOKEN` is a scoped
  token (project releases and source maps only).
- Make an `og:image`.
- Close finished issues.
- Decide on the fuller CSP after trying it by hand.
