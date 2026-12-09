# Full CMP matrix, December 9 2026 (London sandboxes, Inth 1.0.2)

Updates all 12 Inth cells (6 frameworks × desktop and emulated mobile) to published npm Inth SDK `1.0.2` (`@inth/sdk`, `@inth/react`, `@inth/nextjs`, `@inth/nuxt`, `@inth/vue`, `@inth/astro`, `@inth/tanstack-start`) against `https://benchmarks-inth.inth.app`. Inth runs in build-time `manifest()` mode on Next.js, Nuxt, Astro and TanStack Start, and in `hosted()` mode on Script and React.

Each Inth cell ran in its own Vercel Sandbox in London (`lhr1`, 4 vCPU, 8 GB RAM, Linux `6.18.56`, Chromium `153.0.8010.12`, Node `v24.23.0`, `--failover-regions none`) on December 9, 2026, paired against its framework's no-CMP baseline on the same VM. Each cell ran 15 measured iterations and 3 warmups for `load`, `accept`, `reject` and `save`, with seed `20261207` and collector `cookiebench-runner-3.2.4` (source hash `f359851e4f7b15d549e882d641cd3205f71af1a18aebd8f02f4fc5b2eb21eb1d`), the same seed and collector as December 7 and 8.

| Profile | Source | CPU | Network | Load window |
| --- | --- | --- | --- | --- |
| Desktop | Usercentrics `run.json` profile, as in `benchmarks/plans/matrix.ts` | 1x | 12.5 MB/s, 0 ms latency | 5 s |
| Mobile | `benchmarks/profiles/mobile.json`, with the matrix plan's 10 s load window | 4x slowdown | 200 KB/s down, 150 ms added latency | 10 s |

The sandboxes didn't all get the same host CPU. Desktop Next.js, Nuxt and TanStack Start and mobile Nuxt ran on `Intel(R) Xeon(R) Processor @ 2.50GHz`; the other cells ran on `@ 2.90GHz`, the model the December 7 and 8 runs recorded. Each comparison is still paired within one VM, but absolute timings on the 2.50 GHz cells aren't directly comparable with the others.

Competitor rows (Cookie Control, CookieYes, Didomi, Enzuzo, iubenda, Ketch, OneTrust, Osano, Usercentrics) are copied unchanged from `results/2026-12-08-matrix/summary.json`, which took them from the December 7, 2026 London (`lhr1`) sandbox run on the same VM image, profiles and collector. Ranks below compare Inth 1.0.2 with those December 7 rows.

## Intervals

Confidence intervals in `summary.json` are Bonferroni-adjusted over each profile's 300-comparison family (600 intervals, per-interval level `0.999917`, 241,000 bootstrap resamples), as in the December 7 and 8 summaries. Each Inth comparison was computed with `cookiebench compare --family sandbox-lhr1:2026-12-09-matrix-<profile> --family-size 300`.

Recomputing only the Inth rows keeps them in the same family. In `packages/analysis`, the interval level is `1 - 0.05 / (2 × family size)`, the resample count depends only on that level, and each comparison's bootstrap seed comes from the candidate run's seed, the metric, the scenario and the two fixture IDs. None of these read other comparisons in the family, so the competitor reports aren't needed. Every recomputed interval reports level `0.9999166…` and 241,000 resamples.

## Inth 1.0.1 -> 1.0.2 (paired medians vs baseline)

Built from the committed December 8 and December 9 `summary.json` files. Ranks are among the 10 CMPs on that framework and profile, lower is better. Added transfer and requests are desktop, inside the load window.

| Framework | Desktop banner | Mobile banner | Mobile ΔLCP | Added transfer | Added requests |
|---|---:|---:|---:|---:|---:|
| Script tag | 128 ms (#2) -> **120 ms** (#2) | 2,523 ms (#5) -> **2,529 ms** (#5) | +920 ms (#7) -> **+928 ms** (#7) | +178.4 KB -> **+178.1 KB** | +3 -> **+3** |
| React (Vite) | 96 ms (#1) -> **89 ms** (#1) | 437 ms (#1) -> **422 ms** (#1) | +116 ms (#1) -> **+100 ms** (#1) | +192.4 KB -> **+24.1 KB** | +11 -> **+3** |
| Next.js | 41 ms (#1) -> **57 ms** (#1) | 236 ms (#1) -> **234 ms** (#1) | +124 ms (#1) -> **+124 ms** (#1) | +151.6 KB -> **+150.7 KB** | +9 -> **+9** |
| Nuxt | 34 ms (#1) -> **34 ms** (#1) | 242 ms (#1) -> **262 ms** (#1) | +264 ms (#2) -> **+260 ms** (#2) | +278.6 KB -> **+283.1 KB** | +31 -> **+39** |
| Astro | 23 ms (#1) -> **23 ms** (#1) | 267 ms (#1) -> **257 ms** (#1) | +1,084 ms (#8) -> **+104 ms** (#1) | +208.0 KB -> **+208.0 KB** | +20 -> **+19** |
| TanStack Start | 45 ms (#1) -> **52 ms** (#1) | 237 ms (#1) -> **235 ms** (#1) | +156 ms (#1) -> **+176 ms** (#1) | +155.2 KB -> **+154.4 KB** | +32 -> **+30** |

- **React (Vite):** 1.0.2 loads 9 requests and 575 KB in the load window on desktop, down from 17 requests and 748 KB, while the banner shows sooner. Decoded bytes fall from 1.40 MB to 0.81 MB.
- **Astro:** mobile ΔLCP drops from +1,084 ms to +104 ms with the same transfer. The LCP element was the article content on all 15 visits in both runs.
- **Next.js and TanStack Start desktop banners** are slower (+16 ms and +7 ms). Both cells ran on the 2.50 GHz CPU; their mobile banners, on 2.90 GHz, didn't move.
- Inth 1.0.2 ranks #1 on banner speed on 5 of 6 frameworks on both desktop and mobile, and #1 on mobile ΔLCP on 4 of 6.

## Other Inth fixtures

Astro static, Vue SPA and Svelte SPA (all `hosted()` mode) were measured the same way on desktop and mobile. `summary.json` doesn't include them because the matrix has no competitor rows for these frameworks. Paired medians vs each fixture's own baseline:

| Fixture | Profile | Banner | ΔLCP | Added transfer | Added requests | Flows verified (load / accept / reject / save) |
|---|---|---:|---:|---:|---:|---|
| Astro static | Desktop | 91 ms | +4 ms | +22.2 KB | +6 | 15 / 15 / 15 / 15 |
| Astro static | Mobile | 411 ms | +88 ms | +22.2 KB | +6 | 15 / 0 / 0 / 15 |
| Vue SPA | Desktop | 83 ms | +8 ms | +19.2 KB | +2 | 15 / 15 / 15 / 0 |
| Vue SPA | Mobile | 439 ms | +96 ms | +19.2 KB | +2 | 15 / 0 / 0 / 0 |
| Svelte SPA | Desktop | 85 ms | +4 ms | +21.7 KB | +2 | 15 / 15 / 15 / 15 |
| Svelte SPA | Mobile | 443 ms | +92 ms | +21.7 KB | +2 | 15 / 0 / 0 / 15 |

All three ΔLCP and transfer comparisons are eligible. The flow failures are listed under known gaps.

## Known gaps

Counts are verified samples out of 15.

- **Inth on mobile React:** `accept` 11/15 and `reject` 12/15. The failed samples lost the choice on reload (`choice-lost-on-reload: public-state-mismatch`). `load` and `save` verified 15/15. December 8 (1.0.1) verified all four flows 15/15 on this cell. A second mobile React sandbox run that day, kept out of `summary.json`, reproduced it: `accept` 10/15 and `reject` 14/15 with the same reason.
- **Inth on desktop Nuxt:** `accept` 13/15 and `reject` 14/15; the failed samples timed out waiting for a visible accept or reject button. `load` and `save` verified 15/15. December 7 and 8 showed the same kind of gap on this cell.
- Every other matrix cell verified all four flows 15/15.
- **Mobile Vue SPA and Svelte SPA:** `accept` and `reject` 0/15. Every sample failed `choice-lost-on-reload`, the same failure as mobile React. On desktop both verified 15/15.
- **Mobile Astro static:** `accept` 0/15, because the controlled scripts didn't run before the measurement cutoff (`missing-script-execution`). `reject` 0/15, because completion was verified only after the cutoff (`observation-window-exceeded`). Desktop verified 15/15.
- **Vue SPA save:** 0/15 on both profiles. The analytics category switch (`consent-banner-category-switch-analytics`) never appeared, so the preferences flow couldn't run.
- Competitor gaps are unchanged from December 7 (CookieYes and Cookie Control have no `save` flow; Ketch shows `banner-missing` on mobile Next.js and Script and on desktop Script and Nuxt; Osano runs scripts before consent on mobile Next.js and Nuxt and on desktop React and Nuxt).
- Raw per-cell reports and envelopes aren't committed, as on December 8.
