# CookieBench

CookieBench measures consent UI and page impact, with consent checks reported separately from performance. It is maintained by the c15t team. There is no overall grade in methodology v3.

The v3 runner keeps every measured attempt, including failed and incomplete attempts. A missing expected banner or failed consent transition cannot become a successful zero. Historical JSON remains importable, but its old scores and ambiguous size units cannot enter v3 comparisons.

The [measurement correctness audit](docs/measurement-audit.md) documents collector fixes, the article workload, mobile emulation, and limits of every reported metric. Earlier v3 timing results remain available as historical evidence, with affected comparisons withheld by current analysis.

Read the [60-second report](docs/cmp-comparison-2026-09-30.md) for key c15t results, or the [full comparison](docs/cmp-comparison-2026-09-30-details.md) for every framework, competitor and failure. The [earlier alpha.3 report](docs/alpha3-benchmarks.md) remains separate historical evidence.

Each published run in `results/` keeps its README and `summary.json`. Its raw evidence, every cell's envelope and log, is a `raw.tar.zst` attached to the release named in the run's `raw.json`, with its SHA-256. Runs before December 2026 committed their raw files instead; they remain in this repository's history. `artifacts/` is gitignored.

## Local setup

Use Node 24 and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install chromium
pnpm cookiebench --help
```

A browser run does not require a database. The default protocol requests 15 measured samples per cell and three excluded warmups. Runs before October 7, 2026 used 30. A two-sample run is a smoke check, not a ranking. Ordinary load warmup observations are excluded and not retained; their counts stay in the configuration. Instrumentation audits retain their warmups separately.

```sh
pnpm cookiebench run --reference correct --iterations 2 --warmups 0 --output artifacts/reference.json
pnpm cookiebench report --file artifacts/reference.json
pnpm cookiebench capabilities verify --reference correct --iterations 1 --warmups 0
```

Reference variants include `correct`, `missing`, `hidden`, `delayed`, `shadow`, `hydration-delay`, `noninteractive`, `leak`, `duplicate`, `backend-error`, and `baseline`. Deliberately broken variants must fail the applicable checks. Their role is to test the collector, not to represent a vendor.

Commands emit JSON. Exit code 0 means success, 1 means an input, runtime, or storage error, and 2 means failed or incomplete measurement, verification, or comparison. Output files are created exclusively. Choose a new path for each run.

## PostgreSQL

The local service binds only to localhost. It uses port 54329 by default, so it does not replace another PostgreSQL server.

```sh
docker compose up -d --wait
cp .env.example .env
node --env-file=.env packages/cli/src/index.ts db migrate
node --env-file=.env packages/cli/src/index.ts run --reference correct --iterations 2 --warmups 0 --database
```

`MIGRATION_DATABASE_URL` is required for migration access. `DATABASE_URL` is the application connection. Production workers should receive SELECT and INSERT access to the benchmark tables, with DDL reserved for migrations. The local example intentionally uses one development role for both.

Storage uses the pinned Effect v4 PostgreSQL client with a bounded pool and ordered SQL migrations. A transaction writes the full envelope, normalized samples, measurements, provenance, capability evidence, and artifact references. Run IDs and sample-attempt keys prevent duplicate ingestion. Reusing a run ID with changed content fails. Database triggers reject changes to raw records; reanalysis inserts a new analysis.

The CLI writes the validated local envelope before database ingestion. If persistence fails, retry the saved file.

```sh
node --env-file=.env packages/cli/src/index.ts db ingest --file artifacts/reference.json
node --env-file=.env packages/cli/src/index.ts report --run-id RUN_UUID
```

Large traces and screenshots belong in artifact storage, with a SHA-256, byte size, media type, and path in the envelope. PostgreSQL stores references, not trace blobs.

## Fixture apps and the matrix

Each `benchmarks/with-<product>-<app>` directory is one framework app: its no-CMP baseline page and one consent SDK, built for production. Its `cookiebench.json` holds what only that app knows: framework, product, the SDK package, port, how it serves, its revision label, and, on the one app per framework and rendering variant that hosts them, `vendors`, which injects the nine competitor CMPs into its baseline page. `packages/matrix` builds every run configuration from these files, [the profiles](benchmarks/profiles), the [scenario catalog](benchmarks/scenarios.json) and the vendor registry in `packages/fixture-support/src/products.ts`. It reads versions from the installed packages and integrity from the lockfile. No configuration is committed.

| App | Product | Baseline hosts the vendors |
| --- | --- | --- |
| `with-c15t-script`, `-react`, `-nextjs`, `-nuxt`, `-astro`, `-tanstack-start` | c15t | yes |
| `with-inth-script`, `-react`, `-nextjs`, `-nuxt`, `-astro`, `-tanstack-start` | Inth | no |
| `with-inth-vue-spa`, `-svelte-spa`, `-sveltekit`, `-angular`, `-solid` | Inth | yes |
| `with-inth-astro-static` | Inth | yes |

A cell is one app's baseline and the arms measured with it on one machine. The matrix pairs every arm with its own app's baseline, so cells can run anywhere and still compare like with like. [Matrix runs](docs/matrix-runs.md) covers planning, running in Vercel Sandboxes or locally, merging a run into `results/`, and testing an unpublished SDK build.

```sh
pnpm cookiebench matrix plan --only react --profile desktop
pnpm cookiebench matrix run --local --only with-inth-react --profile desktop --iterations 2 --warmups 0 --out artifacts/smoke
```

To add a framework, add its app with a `cookiebench.json`, add the framework to the schema and to `frameworkPackages` in `packages/matrix/src/protocol.ts`, then run `pnpm vitest run packages/matrix`, which checks ports, the vendor host and the generated configurations, and `pnpm --filter @cookiebench/matrix test`, whose browser tests build and measure every app.

[CPU calibration](docs/cpu-calibration.md) records Chrome DevTools' low-tier and mid-tier slowdown rates for the current host and browser. Save one calibration with `cpu calibrate`, then reuse it with `--cpu-calibration` across every compared fixture. Calibration runs separately from fixture visits; the presets do not represent an actual phone, and network settings remain unchanged.

Use the same content, framework version, browser revision, profile, policy, script workload, cache state, and scenario for a CMP and its baseline. The SDK deployment mode does not establish where its backend runs. Fresh visitors use isolated browser contexts. Returning visitors obtain consent by performing the actual action before the measured visit.

The c15t apps' `sdk.typecheck.ts` files exercise valid SDK calls and require invalid category names or payloads to fail compilation. Stylesheet declarations cover CSS only. No ambient declarations replace the vendor's API types.

Normal action scenarios probe the shared page control at a declared 500 ms after input. A separate `save-page-probe-100ms` scenario retains the early probe. The default script-tag dialog blocked that 100 ms probe in two local checks, including a rerun with rendered-visibility and overlay checks. The failure remains visible rather than subtracting its animation duration. Dismissal timing includes the configured animation and dialog/overlay disappearance. `banner.visible` and `action.dismissed` share one predicate: the banner is visible while any part has non-zero opacity inside the viewport. A fade-in therefore adds about one frame to appearance, while a fade-out adds its full duration to dismissal. `action.dismissal-started` records the first post-input inspection where the banner, or the open preferences panel for save and withdraw, loses more than 1% of its rendered footprint (effective opacity times viewport area), stops accepting pointer events, or is no longer visible. It separates response latency from the exit animation.

A scenario ID means the same conditions everywhere: `benchmarks/scenarios.json` defines each one once. Every desktop cell uses `benchmarks/profiles/desktop.json`, `desktop-article-v1-browser-ua`, which sends Chrome's user agent without the `HeadlessChrome` token, because Usercentrics' bot detection matches that token and then grants implicit consent without a banner. The emulated mobile profile already sets its own user agent. Every cell runs the published scenarios, `load`, `accept`, `reject` and `save`; the catalog also defines others, such as `accept-early` (input before readiness) and `accept-large` (20 controlled scripts), for `--scenario`. Earlier revisions differed. Vue, Nuxt and Astro before `3.2.1-article-v1` probed at 100 ms, ran returning-visitor and withdrawal scenarios with a cold cache, and declared a `save-post-dismissal` scenario instead of `save-page-probe-100ms`. CookieYes and Usercentrics before `3.2.1-article-v1-next-client-effect` used a `desktop-local` profile and a 1,500 ms load window. Read results from those revisions against the scenario definitions recorded in their envelopes.

Current baselines isolate initial page load. They do not yet provide an ungated action-script workload for attributing post-accept script cost. Action timings remain reported for the CMP itself; unavailable baseline action values are not manufactured.

Competitor selectors, placements and captured script hashes live in the vendor registry, `packages/fixture-support/src/products.ts`; see the [adapter inventory](docs/competitor-adapters.md) for native UI support, public SDK integration, and configuration limits. A selector or adapter fix creates a new revision and requires a complete rerun. CookieYes site `830009093fab466a1ff5d9a1` renders only on its registered domain, `benchmarks-with-cookie-yes.vercel.app`, so the matrix gives CookieYes its own cell that serves both its arm and its baseline under that hostname with `resolveHost`. Its readiness waits for `cookieyes_banner_load`, because the consent API exists before the banner's buttons respond. The site's preference center shows a toggle only for its Uncategorised category, so a measurement-only save cannot be expressed; the adapter declares no `save`, and save scenarios record `unsupported-action`, a fixture configuration gap rather than a missing product feature. The separate c15t and CookieYes script-tag comparisons use asymmetric hosting; see [Reports and comparisons](#reports-and-comparisons).

Adapters can set `readinessSource: "public-state"` to require `ready === true` on their configured `stateGlobal` bridge. This gates ready-mode input and returning-visitor preparation, supplies the observer's readiness timestamp, and checks restoration without a DOM marker. Restoration still requires the exact expected consent and effective categories. Omitting `readinessSource` preserves the existing `ready` selector behavior. Readiness diagnostics identify the selected source; public-state evidence does not claim a selector check.

Some vendors only render for their registered domain. A fixture can set `resolveHost: "127.0.0.1"` and use that domain in its `url`. The benchmark browser then resolves the hostname to the local fixture server with `--host-resolver-rules`; Node-side readiness and log requests keep using `127.0.0.1`. For HTTPS URLs, the runner creates a one-day self-signed certificate, passes it to fixture servers through `COOKIEBENCH_TLS_CERT` and `COOKIEBENCH_TLS_KEY`, and pins its public key with `--ignore-certificate-errors-spki-list`, so no other certificate error is ignored. `serve.ts --tls-port` opens the HTTPS listener alongside the plain one, and needs `openssl` on the host. Serve every arm of a comparison the same way, so TLS and hostname conditions match.

## Reports and comparisons

Published cross-CMP results are not like-for-like and are not a ranking:

- c15t fixtures from revision `3.3.0` call the remote Inth backend, as competitor fixtures call their vendors' remote services. Earlier c15t revisions called a controlled local test backend on the same machine, which returned almost at once on the desktop profile.
- The fixture server injects each competitor where its own snippet goes: most at the start of `<head>`, iubenda at the end of `<head>`, and Cookie Control before `</body>`. On Next.js, CookieYes installs once the page has hydrated. Each competitor row's `revision` names its placement.

Baseline deltas describe each fixture's own setup. A difference between two CMPs mixes product cost with backend location and script placement. The [September 30 report](docs/cmp-comparison-2026-09-30-details.md) labels each row with both.

A matrix cell collects the paired baseline and CMP samples in one run. Compare its envelope directly:

```sh
pnpm cookiebench compare --file artifacts/smoke/cells/react.inth.desktop.inth/envelope.json --metric page.lcp
```

The full flow configuration provides absolute action timings. Its action scenarios cannot supply matched baseline page-impact comparisons while the baseline remains load-only.

Keep the baseline and CMP fixtures in one configuration, as every matrix cell does, so the runner interleaves their paired samples. Independently collected runs do not establish paired observations.

[Instrumentation overhead](docs/instrumentation-overhead.md) runs separately with `cookiebench instrumentation audit`. The [September 2026 source and competitor record](docs/v3-measurements.md) reports the measured fixtures, failed attempts, and validity limits. Reports from before December 2026, including the two c15t and CookieYes script-tag comparisons of [October 1](docs/cookieyes-c15t-script-comparison-2026-10-01.md) and [October 2](docs/calibrated-cookieyes-c15t-comparison-2026-10-02.md), cite configuration files and batch plans that are in this repository's history at the commits they name.

Reports retain measured zeroes and explicit `unavailable`, `unsupported`, and `failed` states. Each metric records attempted, available, included, excluded and missing counts, alongside median, p75 and spread. A raw incomplete attempt may contribute a valid observation when only an unrelated required metric is unavailable. Behavioral failures and invalid collector methods still exclude values. Correctness is reported independently as verified, failed or unknown and requires explicit completion evidence. An unsupported adapter action remains a fixture capability gap, not proof that the product lacks the feature. Stored primary outcomes and nested followup outcomes remain separate from their combined attempt status. Comparisons use paired baseline differences. Only an eligible comparison reports an uncertainty interval and a directional conclusion; an ineligible comparison keeps its signed differences and stays inconclusive. Each comparison reports the median of within-pair differences, which carries the conclusion, and the change in p75: p75(candidate) minus p75(baseline) over the same pairs. `pairDifferenceP75` is the 75th percentile of within-pair differences, not a change in p75. Both estimates get paired percentile-bootstrap intervals with a Bonferroni-adjusted level over a declared comparison family, two intervals per comparison, so all intervals in the family hold jointly at 95%. By default the family is every fresh-load comparison in one `compare` invocation. `--family <id> --family-size <count>` declares a larger family shared by several invocations; `matrix merge` declares every planned load comparison of the run, per profile. Each analysis records the family, its size and the per-interval level. Each comparison draws its own bootstrap stream, derived from the run seed and the comparison's metric, scenario and fixtures. Analyses recorded before `cookiebench-analysis-v3.3.0` still decode as written, including `p75Difference`, unadjusted 95% intervals and verdicts on ineligible comparisons; those verdicts are not evidence. An ineligible or incomplete comparison exits nonzero; a smaller value alone does not establish a winner.

The measured quantities include observed DOM visibility, action-to-dismissal, public permission state, controlled script execution, bounded LCP and CLS, native interaction timing, long-task blocking, and initial/deferred network bytes. Encoded body bytes, decoded body bytes, and transferred bytes are separate quantities. Native paint and layout entries use the versioned bounded collector, with CLS session windows and recent-input exclusions. These are main-frame foreground observations through a declared cutoff, not field Core Web Vitals for a whole visit or every frame. The raw web-vitals snapshots remain unfinalized diagnostics; `page.lab-inp` is withheld. Primary and followup interaction durations use trusted related-event timestamps and native interaction IDs. Missing browser timing never becomes zero. See the [measurement audit](docs/audit-vitals-actions.md).

DOM visibility timestamps record when the observer inspected layout. They do not establish painted pixels. `page.primary-content-paint` separately uses a positive native Element Timing render timestamp for the declared primary image. LCP attribution identifies content, consent UI, other content, or unavailable element identity, alongside the native candidate size and URL. A consent banner becoming LCP does not establish an equal delay to the article. When the declared primary content is absent, its image is still loading, or its Element Timing paint has not occurred by the cutoff, `page.lcp` is unavailable as right-censored, because a later and larger candidate cannot be excluded. The raw candidate remains in diagnostics.

Load scenarios require page paint and layout observations. Action scenarios retain unavailable page vitals without failing solely for those values, because early input can stop LCP observation; their consent, dismissal, script, and page-response checks still apply. Every scenario requires the initial byte total, with one exception for actions: initial requests start before the input, so a response still arriving at an action's cutoff was arriving when the input landed. A banner that is ready early can take the click while the hero image downloads. That total stays unavailable with its reason, and the sample does not fail for it. A failed, unmeasured or inconsistent response still fails the sample. From methodology 3.2.4, a request the page cancels after its response began, such as the Usercentrics consent POST abandoned once its 201 arrives, counts the response header and body bytes received before the cancel. Chromium reports no final total for it, so that row is a lower bound and carries `cancelledAfterResponse` in the raw requests.

Load observation runs from navigation through the configured `observationMs`, even if readiness takes longer. Action observation ends at captured input plus `observationMs`. DOM state freezes at that cutoff; consent applied later cannot establish timed success. If the timed check cannot verify completion, a separate correctness snapshot records public state and visibility with its own observation time. Completion verified only after cutoff makes the sample incomplete, without inventing a late duration. Reports treat that dismissal, consent-effective or preferences-visible endpoint as right-censored: it counts toward percentiles as a value beyond `observationMs`, and `censoring` records the censored count and window. A median or p75 that falls among censored visits is null and listed in `censoring.exceedsWindow` rather than computed from the visits that finished in time; mean and max are withheld whenever any visit is censored. Visits with other failures, including no verified completion, stay excluded. Chrome queues paint entries only after frame presentation, so native observers stay connected for a 250 ms grace after the cutoff before their queues drain. Entries are still admitted by occurrence time: late delivery does not discard an in-window observation, and a paint after the cutoff cannot enter. DOM milestones, state and input admission still freeze at the cutoff. A paint entry the browser has not queued within the grace is lost. Interaction durations crossing the cutoff remain unavailable. Long-task blocking clips each observed task tail to the declared interval; an unfinished task not yet exposed by the browser cannot be reconstructed. Network snapshots use browser event timestamps and withhold totals if target coverage is incomplete. Returning preparation and reload-persistence checks run outside the timed window. Followup diagnostics retain planned input time, actual trusted input time, and dispatch lateness.

Local repeats do not establish field Core Web Vitals. Capability verification covers the executed fixture, mode, policy, and flows only; it is not legal certification. Default presentation and custom presentation are separate configurations. Banner coverage is descriptive and does not reduce a score.

## Historical import

Preview an import before writing it, or add `--database` to persist it.

```sh
pnpm cookiebench import legacy --file benchmarks/old/results.json
node --env-file=.env packages/cli/src/index.ts import legacy --file benchmarks/old/results.json --database
```

Imports preserve the exact UTF-8 source text, JSON, source path, SHA-256, record identities, and observed sample counts. The methodology is `legacy`, the collector is `legacy-unknown`, units remain `unknown-ambiguous`, and comparison eligibility is false. Reruns deduplicate by source hash. Counts come from stored detail arrays, not claimed iteration totals.

The prior physical database and writer are absent from this checkout. This implementation does not claim a production database cutover or a lossless export of that missing store. Obtain its schema, writer, export, and backup before planning one.

## Validation

```sh
pnpm check
pnpm test:unit
```

Repository tests use a real, disposable PostgreSQL database when `TEST_DATABASE_URL` is set. They apply migrations, exercise concurrent retries, verify immutable records, test transaction rollback after a partial insert, and check legacy reconciliation.

```sh
docker compose exec postgres createdb -U cookiebench cookiebench_test
TEST_DATABASE_URL=postgres://cookiebench:cookiebench@127.0.0.1:54329/cookiebench_test pnpm exec vitest run packages/db/test/repository.test.ts
```

Create that disposable database first. Tests insert records and never erase existing tables. Without the variable, database integration tests are explicitly skipped. The process-level CLI cancellation regression is opt-in because it launches Chromium and a production fixture.

```sh
COOKIEBENCH_CLI_BROWSER_TESTS=1 pnpm exec vitest run packages/cli/test/interrupt.test.ts
```

It sends SIGINT to a spawned CLI, requires exit code 130, and confirms that the detached server has closed. The CLI also handles SIGTERM with exit code 143 after cleanup. Browser checks need the installed Chromium revision. Keep measurement workloads serial on each machine.

The [v3 proposal](docs/cookiebench-v3-proposal.md) records the original audit and intended methodology. Runtime schemas and executable checks determine what this implementation currently accepts.

The workspace catalog in `pnpm-workspace.yaml` pins every fixture's SDK and framework version. The [alpha.4](docs/alpha4-upgrade.md) and [alpha.3](docs/alpha3-upgrade.md) upgrade records describe earlier c15t releases. The [earlier framework validation record](docs/v3-validation.md) preserves the published Astro alpha.2 failure.

The [integration-maintenance task template](docs/integration-maintenance.md) defines the evidence and rerun gates for agent-proposed fixture updates.
