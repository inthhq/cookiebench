# CookieBench · London · 23 December 2026

Inth 1.0.11 loaded successfully in all 180 measured page loads across six setups. Solid 2 and Svelte SPA verified every consent action on both profiles. Once the runner handled Angular’s switch correctly, both Angular follow-up runs verified every action too. Vue customization and the delay on static Astro mobile need investigation. One SvelteKit desktop follow-up also missed readiness.

[All 120 rows with sample counts, ranges and failure codes](matrix.csv) · [Full merged results](summary.json)

## Comparability

**Withhold the SvelteKit Inth timing comparison.** The baseline requested `/baseline` and followed a 308 to `/baseline/` on every load. Inth loaded directly from `/`. The mobile baseline's median time to first byte was 161.4 ms against 7.9 ms for Inth. This gives Inth a head start. The archived summary and CSV preserve the original estimates and statistical eligibility flags for auditing. Leave these two rows out of performance comparisons. Each SvelteKit competitor followed the same redirect as its own baseline.

The current SvelteKit fixture requests the canonical path directly. These historical results predate that change. No constant correction has been applied. The Angular follow-up used a different adapter and a separate comparison family. It does not replace the original observations.

## Inth load results

Each row compares the production page with its own SDK-free baseline. Times are in milliseconds. Parentheses give the observed minimum and maximum around the median. The banner time is the first DOM observation of visibility. It does not measure paint or when a choice takes effect. LCP is largest contentful paint. The change is the median of paired differences, with its adjusted interval in brackets. Positive values indicate more time or transfer. An interval that includes zero is inconclusive.

| Setup | Profile | Banner | Baseline LCP | Inth LCP | Paired LCP change | Added kB |
|---|---|---:|---:|---:|---:|---:|
| Angular 22.2.0 | Desktop | 307 (282–406) | 116 (104–144) | 184 (176–236) | +72 [56, 96] | +264.7 |
| Astro static 5.18.2 | Desktop | 117 (86–159) | 84 (76–152) | 92 (84–116) | +8 [-4, 20] | +23.3 |
| Solid 2.0.4 | Desktop | 149 (95–196) | 92 (80–96) | 176 (164–184) | +84 [76, 92] | +232.7 |
| Svelte SPA 5.57.1 | Desktop | 102 (83–122) | 92 (84–96) | 100 (92–112) | +4 [0, 20] | +27.8 |
| SvelteKit 3.5.1 | Desktop | 57 (45–70) | — | — | withheld | — |
| Vue SPA 3.5.43 | Desktop | 103 (87–148) | 108 (96–116) | 120 (112–132) | +20 [4, 24] | +25.2 |
| Angular 22.2.0 | Mobile | 3886 (3853–3959) | 3204 (3196–3224) | 4904 (4888–4928) | +1700 [1688, 1716] | +264.7 |
| Astro static 5.18.2 | Mobile | 454 (432–1060) | 2852 (2836–2864) | 2964 (2948–2972) | +112 [104, 120] | +23.3 |
| Solid 2.0.4 | Mobile | 479 (470–601) | 3104 (3096–3116) | 4452 (4440–4492) | +1352 [1336, 1376] | +232.7 |
| Svelte SPA 5.57.1 | Mobile | 452 (439–642) | 3128 (3124–3148) | 3252 (3224–3272) | +116 [100, 144] | +27.8 |
| SvelteKit 3.5.1 | Mobile | 248 (233–257) | — | — | withheld | — |
| Vue SPA 3.5.43 | Mobile | 446 (433–549) | 3168 (3160–3180) | 3272 (3264–3308) | +100 [96, 124] | +25.2 |

### What affected the mobile experience

The largest paired LCP increases were Angular (+1,700 ms) and Solid (+1,352 ms). Their initial transfers grew by 264.7 kB and 232.7 kB respectively. On a 200 kB/s connection, transferring that much extra data alone would occupy about 1.32 and 1.16 seconds of bandwidth. The same paired changes appeared in primary content paint. Contention for bandwidth is a plausible contributor. These measurements do not isolate download, execution and scheduling costs.

Solid’s banner appeared at a median of 479 ms while the main content painted at 4,452 ms. On Angular those medians were 3,886 ms and 4,904 ms. The two timings answer different questions. SvelteKit’s banner appeared at 248 ms. The other three setups added 100–116 ms to mobile LCP.

## Inth consent checks

Each entry gives **verified / failed / unknown** out of 15. CookieBench treats an assertion failure separately from an attempt where the collector could not establish correctness. The original observations remain in the table, including the desktop Angular automation issue.

| Setup | Profile | Load | Accept | Reject | Custom save |
|---|---|---:|---:|---:|---:|
| Angular | Desktop | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 0 / 0 / 15 |
| Astro static | Desktop | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| Solid 2 | Desktop | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| Svelte SPA | Desktop | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| SvelteKit | Desktop | 15 / 0 / 0 | 14 / 1 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| Vue SPA | Desktop | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 0 / 0 / 15 |
| Angular | Mobile | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| Astro static | Mobile | 15 / 0 / 0 | 0 / 15 / 0 | 0 / 0 / 15 | 15 / 0 / 0 |
| Solid 2 | Mobile | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| Svelte SPA | Mobile | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| SvelteKit | Mobile | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 |
| Vue SPA | Mobile | 15 / 0 / 0 | 15 / 0 / 0 | 15 / 0 / 0 | 0 / 0 / 15 |
| **Total** | **Both** | 180 / 0 / 0 | 164 / 16 / 0 | 165 / 0 / 15 | 135 / 0 / 45 |

- **Angular** had 15 unknown desktop saves when Playwright checked the switch before Angular updated its accessibility state. The original mobile run passed. The corrected adapter clicks the unchecked analytics switch once, then uses the same permission, script and reload checks. The [separate follow-up](angular-switch/summary.json) on the same builds verified 15/15 for every scenario on each profile. Its 240 observations including baselines are outside the main matrix.
- **Vue SPA** had 30 unknown saves. The Customize interaction triggered a browser error in local reproduction with 1.0.11. The London runner could not complete the save. Accept and Reject passed.
- **Static Astro** missed the 1,500 ms mobile cutoff on all 15 accepts and all 15 rejects. Accept lacked the required permissions and executions at cutoff. Reject lacked timely confirmation. All 30 primary visits showed the requested state later and restored it after reload. The first controlled request on Accept reached the server about 1.1 seconds after the cutoff. That timestamp does not give the precise completion time.
- **SvelteKit** missed readiness and public state in one desktop Accept follow-up (pair `accept:13`). The primary visit persisted the choice. The cause is unresolved.
- **Solid 2** used Vite’s default code splitting in both builds. Forcing a separate SDK chunk caused an event initialization error with Vite 8.3.1 and Inth 1.0.11. The early request and static banner remained enabled.

## All products

Each scenario has 180 visits per product across six setups and two profiles. The last column counts rows the automated checks accepted for a paired LCP comparison out of 12. The manual SvelteKit exclusion above reduces usable Inth comparisons to 10. The CSV includes raw measured ranges even when the paired comparison is withheld.

| Product | Load V/F/U | Accept V/F/U | Reject V/F/U | Custom save V/F/U | Eligible LCP |
|---|---:|---:|---:|---:|---:|
| Inth | 180 / 0 / 0 | 164 / 16 / 0 | 165 / 0 / 15 | 135 / 0 / 45 | 12/12 |
| Cookie Control | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 0 / 0 / 180 | 12/12 |
| CookieYes | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 0 / 0 / 180 | 12/12 |
| Didomi | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 12/12 |
| Enzuzo | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 0/12 |
| Ketch | 0 / 180 / 0 | 0 / 180 / 0 | 0 / 180 / 0 | 0 / 180 / 0 | 0/12 |
| OneTrust | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 12/12 |
| Osano | 0 / 180 / 0 | 0 / 0 / 180 | 0 / 0 / 180 | 0 / 0 / 180 | 0/12 |
| Usercentrics | 0 / 180 / 0 | 0 / 180 / 0 | 0 / 180 / 0 | 0 / 180 / 0 | 0/12 |
| iubenda | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 180 / 0 / 0 | 12/12 |

Didomi, Enzuzo, iubenda and OneTrust verified all 720 visits each. CookieBench withheld all 12 Enzuzo LCP comparisons because a remote asset URL or content digest changed within each run. The other 36 withheld comparisons came from the three products with no verified loads. Cookie Control and CookieYes lack a declared custom-save action in these adapters. Ketch and Usercentrics did not show the expected banner. Osano and Usercentrics triggered controlled scripts before consent in these configurations. Vendor setup and regional eligibility need to be checked before drawing product conclusions. A missing banner cannot establish a performance advantage.

### Paired LCP change on emulated mobile

Each value gives the median change in milliseconds against that product’s own baseline on the same host. Only eligible measurements appear here. Cookie Control and CookieYes lack the custom-save check, and CookieYes uses a separately paired HTTPS origin. A positive median alone does not establish a slowdown.

| Setup | Inth | Cookie Control | CookieYes | Didomi | iubenda | OneTrust |
|---|---:|---:|---:|---:|---:|---:|
| Angular | +1700 | +300 | +104 | +1232 | +504 | +288 |
| Astro static | +112 | +496 | +188 | +1424 | +672 | +672 |
| Solid 2 | +1352 | +324 | +172 | +1256 | +624 | +448 |
| Svelte SPA | +116 | +308 | +128 | +1244 | +580 | +352 |
| SvelteKit | withheld | +480 | +168 | +1412 | +668 | +520 |
| Vue SPA | +100 | +308 | +100 | +1256 | +548 | +316 |

## Method and reproduction

The [matrix protocol](../../docs/matrix-runs.md) describes the profiles, scenario definitions and pairing. The original Angular revision used the default Save interaction. The [follow-up](angular-switch/summary.json) added an explicit click on the unchecked analytics switch. Both historical runs used the same revision label. Their configuration hashes distinguish them. New runs use a distinct revision label. To select these six setups with the current adapters, run

```sh
pnpm run --silent cookiebench matrix plan --only angular,solid,svelte,sveltekit,vue,with-inth-astro-static
```

The main run used Vercel CLI 68.9.0, a frozen production build snapshot, London lhr1 with failover disabled, four vCPUs per sandbox, concurrency up to 60 and zero retries. Some mobile timeouts were extended by five minutes so collection could finish. The protocol and number of visits stayed fixed. A short pilot and a switch diagnostic contributed no measured samples. Bundled vanilla JS and server-rendered Astro were excluded.

Each product ran on the same machine as its own baseline, interleaved in seeded order (20261207). Each scenario had three warmups and 15 measured visits on each side. The 120 comparisons of a product with its baseline contain 7,200 matched pairs, or 14,400 measured visits. The collector, lockfile, browser and Node versions matched. Hardware varied between 2.50 and 2.90 GHz Intel Xeons. Load intervals use CookieBench’s paired bootstrap with a 95% family level and Bonferroni adjustment over all 300 planned comparisons per profile. The extra Angular run has its own family. Interpret differences within each pair. These lab measurements cannot establish a head-to-head vendor ranking.

Chromium 153.0.8010.12, Playwright 1.63.0, Node 24.24.0, Linux 6.18.67. Desktop used 1365 × 768, 12.5 MB/s and no added latency. Mobile used 390 × 844 with touch emulation, 4× CPU slowdown, 200 kB/s download, 93.75 kB/s upload and 150 ms latency. Both used the GB profile. The consent services were live.

## Evidence

The [main archive manifest](raw.json) and [Angular follow-up manifest](angular-switch/raw.json) record SHA-256 checksums and the intended release names. The raw archives are pending separate publication. The tables use the original 120 cells. The Angular follow-up adds 240 observations outside those totals.
