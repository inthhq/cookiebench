# Framework matrix

The matrix answers "which CMP should I use on my framework?" It runs every CMP on each framework that has a fixture app: the script tag, React (Vite), Next.js, Nuxt, Astro (SSR and static), TanStack Start, Vue, Svelte, SvelteKit, Angular and Solid 2. [Matrix runs](matrix-runs.md) covers how to run it.

## Layout

Each fixture app serves its own baseline and one SDK. For each framework and rendering variant, one app's baseline also hosts the competitors (`vendors` in its `cookiebench.json`):

| Arm | URL | Page |
| --- | --- | --- |
| Baseline | `/baseline` | The article with no CMP |
| The app's SDK (Inth or c15t) | `/` | The framework's fixture, set up as the SDK's docs recommend |
| Each competitor, on the hosting app | `/baseline?cmp=<vendor>` | The baseline page with that vendor's snippet |

The fixture server (`packages/fixture-support/src/serve.ts`) answers `?cmp=<vendor>` on the baseline document by inserting the vendor's bootstrap. It refuses an unknown vendor, or `?cmp` on any other page, so a typo can't measure the baseline as a CMP. Static frameworks get every vendor's document encoded before the server listens, so no visit pays for compression.

Every arm is measured against its own app's baseline page, served by the same fixture server in the same cell. Apps whose framework needs it, such as Nuxt, Astro's server output and SvelteKit, build the baseline separately so it loads no SDK code. CookieYes gets its own cell with its baseline on the registered host; see [Host and profile](#host-and-profile).

Both Astro builds report the Astro framework version. Group summary rows by `app` and profile so `astro-static` and `astro` stay separate. For older summaries, the first component of the dot-separated cell ID is the app name. Use `--only with-inth-astro-static` to run just that build.

## Vendor placement

Competitors load from their generic snippet, the one each vendor tells you to paste into your page:

| Vendor | Placement |
| --- | --- |
| Cookie Control | End of `<body>` |
| iubenda | End of `<head>` |
| CookieYes, Didomi, Enzuzo, Ketch, OneTrust, Osano, Usercentrics | Start of `<head>` |

The matrix uses each vendor's snippet on every framework, so each vendor loads the same way everywhere. The one exception is CookieYes on Next.js, which installs once the page has hydrated: inserted earlier, it causes a React hydration mismatch and the banner never accepts input. Some vendors also ship framework packages, such as Didomi's React and Vue SDKs. The matrix doesn't use them.

## Host and profile

CookieYes renders only on its registered host, `benchmarks-with-cookie-yes.vercel.app`. That host breaks two other vendors. `vercel.app` is on the Public Suffix List, so the browser rejects iubenda's consent cookie and the choice is lost on reload. Cookie Control shows no banner there, which looks like its API key is locked to other domains.

So CookieYes runs in its own cell, with its own baseline, over HTTPS on the registered host, which the runner resolves to the local server with a run-scoped certificate. Every other arm uses the plain local origin (`http://127.0.0.1:<port>`).

CookieYes is measured against its own baseline under the same hostname and TLS. Its cost is a paired difference like every other arm's, but compare its absolute timings with the others knowing it pays for TLS that they don't.

The desktop profile uses a browser user agent instead of HeadlessChrome, because Usercentrics treats HeadlessChrome as a bot and shows no banner. The mobile profile already sends a mobile browser user agent.

## Cohorts

Every cell runs load, accept, reject and save, 15 measured visits each after 3 warmups, with its arms interleaved with the baseline. Load comparisons are paired with the baseline; action timings are reported for the CMP alone, since the baseline has no banner to act on. The instrumentation audit runs separately.

## Known gaps

- **Osano byte totals.** Osano starts a Web Worker. The collector can't prove it saw every worker request, so it withholds request and byte totals for Osano visits. Earlier Osano runs show the same gap. Osano's paint and banner timings are still measured.
- **CookieYes and Cookie Control save.** Neither adapter has a granular save flow, so their save scenarios report `unsupported-action`.

## What the matrix doesn't say

The fixtures are local. Competitor scripts and backends are remote, while each Inth and c15t fixture talks to the live Inth backend. Results compare products as deployed from this machine and network, under emulated profiles. They're not production field data.

## Framework-specific controls

- The SvelteKit baseline uses `/baseline/` to avoid an extra redirect on the SDK-free page and competitor pages.
- The Angular SPA starts consent with `provideInth()`. It omits the optional `addFirstPaint()` post-build step. That step can show the stock banner before Angular starts, then replay a choice when the application loads. Measure it as a separate configuration and check both the time to see the banner and the time for a choice to take effect.
- Angular renders the analytics switch as a button with `role="switch"`. Its `aria-checked` value can update on the next render. The fixture's `savePreparation` clicks the unchecked switch once before the runner tries the Save button. The runner still verifies the resulting permissions and script execution.
- Solid 2 uses Vite's default code splitting for both builds. With Inth 1.0.11 and Vite 8.3.1, forcing the SDK into its own chunk can call Solid's event delegation before the entry has initialized it. The consent build retains the SDK plugin's early request and static banner.
