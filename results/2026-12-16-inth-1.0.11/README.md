# Inth 1.0.11 on Vercel Sandbox, December 16, 2026

All 300 Inth page loads passed across ten fixtures on desktop and emulated mobile. Of 900 consent actions, 838 passed, 17 failed an assertion and 45 remained unverified. Sixteen of the 20 fixture and profile combinations passed every check.

## Page load

Banner time is the median time from navigation until the runner detected a visible banner in the DOM. The other columns show the median change in largest contentful paint (LCP) and initial transfer size for each app compared with its own baseline without Inth. Times are in milliseconds and transfer sizes are in decimal kilobytes.

| Fixture | Desktop banner | Mobile banner | Desktop ΔLCP | Mobile ΔLCP | Desktop ΔKB |
| --- | ---: | ---: | ---: | ---: | ---: |
| TanStack Start | 43 | 233 | +16 | +172 | +166.3 |
| Next.js | 40 | 235 | +12 | +136 | +162.3 |
| Nuxt | 27 | 237 | +28 | +320 | +245.1 |
| SvelteKit | 44 | 242 | +32 | +492 | +238.8 |
| Astro SSR | 24 | 257 | +12 | +104 | +223.6 |
| Vue SPA | 90 | 422 | +20 | +92 | +25.1 |
| React | 103 | 424 | +12 | +120 | +26.8 |
| Svelte SPA | 101 | 434 | +4 | +120 | +27.6 |
| Astro static | 103 | 439 | +4 | +108 | +23.2 |
| Script tag | 88 | 959 | +4 | +120 | +23.9 |

The article was the largest contentful element on all 150 mobile Inth loads. SvelteKit added the most time to mobile LCP at 492 ms, with an adjusted interval of 480 to 504 ms. Its banner appeared after 242 ms. The script tag had the latest banner at 959 ms and added 120 ms to LCP.

All mobile LCP increases were conclusive against each app's baseline. On desktop, the LCP differences for React, Svelte SPA, Astro static and the script tag were inconclusive. [The summary](summary.json) includes the intervals, adjusted across 50 comparisons per profile.

## Consent checks

- **Vue SPA** had 30 unverified saves, 15 on each profile. The runner timed out waiting for the analytics switch before it could attempt to save.
- **Astro static on mobile** failed all 15 accept checks. The expected permissions were missing and neither controlled script ran within 1,500 ms. The runner could verify all 15 rejects only after that cutoff.
- **Next.js on mobile** passed 13 of 15 save checks. On two visits, the page control did not respond to the probe 500 ms after input.

Every other Inth flow verified 15 of 15 attempts. The lost choices on reload seen in the [December 9 run](../2026-12-09-matrix/README.md) on mobile React, Vue SPA and Svelte SPA did not recur. The collector source and fixture revisions changed between runs, so this comparison cannot isolate the effect of the SDK update.

## How the run worked

Each fixture ran against its own baseline on a London VM in `lhr1` with four vCPUs on an Intel Xeon at 2.90 GHz. The sandboxes ran Linux 6.18.67, Node 24.24.0 and Chromium 153.0.8010.12. Each scenario used three warmups and 15 measured iterations with seed `20261207`. The [matrix protocol](../../docs/matrix-runs.md) defines the profiles and pairing. This run covered Inth only.

The first launch timed out before the runner could collect results. The runner retried all 20 combinations. A separate download script checked the configuration hashes and retrieved the results and logs from the retries.

The script-tag fixture assumed that `inth.init()` returned a client immediately. That assumption broke its readiness check. We reran both script-tag profiles using `window.inth` for subscriptions and state reads. The summary uses those corrected runs.

All 20 configurations matched the final plan. The merge checked collector and runtime versions across the results.

## Raw data

Download the [raw archive](https://github.com/inthhq/cookiebench/releases/download/results-2026-12-16-inth-1.0.11/raw.tar.zst) and check its SHA-256 against [the manifest](raw.json). It contains the plan, configurations, result envelopes, logs and outcomes for all 20 runs. The archive omits owner names and uses relative output paths in the logs. The measurement files are unchanged.
