# Full CMP matrix, December 7 2026 (London sandboxes, Inth 1.0)

Ten CMPs across all six CookieBench frameworks, desktop and emulated mobile: Inth `1.0.0`, Cookie Control, CookieYes, Didomi, Enzuzo, iubenda, Ketch, OneTrust, Osano and Usercentrics. The frameworks are Script, React, Next.js, Nuxt, Astro and TanStack Start.

Inth runs published `1.0.0` npm packages (`@inth/sdk`, `@inth/react`, `@inth/nextjs`, `@inth/nuxt`, `@inth/astro`, `@inth/tanstack-start`) against its live hosted backend (`https://benchmarks-inth.inth.app`), in build-time `manifest()` mode on SSR frameworks (Next.js, Nuxt, Astro, TanStack Start) and `hosted()` mode on Script and React.

Every CMP, framework and profile ran in its own Vercel Sandbox in London (`lhr1`, 4 vCPU, 8 GB RAM, Linux `6.18.56`, Chromium `153.0.8010.12`, Node `v24.23.0`), paired beside the framework's no-CMP baseline on the same VM so every difference is within-machine. Failover regions were disabled (`--failover-regions none`), keeping all traffic on GB egress IPs.

Each cell ran 15 measured iterations and 3 warmups across all four scenarios (`load`, `accept`, `reject`, `save`) with seed `20261207` and collector hash `f359851e4f7b15d549e882d641cd3205f71af1a18aebd8f02f4fc5b2eb21eb1d` (`cookiebench-v3.2.4`). Confidence intervals are Bonferroni-adjusted over each profile's 300-comparison family (6 frameworks × 10 CMPs × 5 compared metrics; 600 intervals, per-interval level `0.999917`).

| Profile | CPU | Network | Load window |
| --- | --- | --- | --- |
| Desktop | 1x | 12.5 MB/s, 0 ms latency | 5 s |
| Mobile | 4x slowdown | 200 KB/s down, 150 ms added latency | 10 s |

## Rebuild summary

`summary.json` is built directly from `reports/` without starting browsers:

```sh
node results/2026-12-07-matrix/summarize.mjs > results/2026-12-07-matrix/summary.json
```

## Known gaps

- **No save flow:** CookieYes and Cookie Control have no granular save-preferences flow, so `save` reads `unsupported-action` across all six frameworks and both profiles.
- **Ketch:** on mobile across all six frameworks, and on desktop for Script and Nuxt, the banner did not appear within the observation window (`banner-missing`).
- **Osano:** on mobile across all six frameworks, and on desktop for React and Nuxt, controlled scripts executed before consent (`forbidden-script-execution` and `forbidden-server-egress`), so load timings were excluded. On desktop TanStack Start, `accept`, `reject`, and `save` frequently hit `restoration-not-ready`.
- **Inth on desktop Nuxt:** 13 of 15 `reject` samples verified (2 hit transient browser timeouts); `load`, `accept`, and `save` verified 15/15.
