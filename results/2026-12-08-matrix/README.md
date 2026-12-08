# Full CMP matrix, December 8 2026 (London sandboxes, Inth 1.0.1)

Updates all 12 Inth cells (6 frameworks × desktop and emulated mobile) to published npm Inth SDK `1.0.1` (`@inth/sdk`, `@inth/react`, `@inth/nextjs`, `@inth/nuxt`, `@inth/astro`, `@inth/tanstack-start`) against `https://benchmarks-inth.inth.app`, measured in London (`lhr1`) Vercel Sandboxes (4 vCPU, 8 GB RAM, Linux `6.18.56`, Chromium `153.0.8010.12`, Node `v24.23.0`, `--failover-regions none`) on December 8, 2026.

Competitor rows (Cookie Control, CookieYes, Didomi, Enzuzo, iubenda, Ketch, OneTrust, Osano, Usercentrics) come from the December 7, 2026 London (`lhr1`) sandbox run on the same VM image, profiles, and collector (`cookiebench-v3.2.4`, `f359851e4f7b15d549e882d641cd3205f71af1a18aebd8f02f4fc5b2eb21eb1d`). Every CMP was paired against its framework's no-CMP baseline on its own sandbox across 15 measured iterations and 3 warmups for `load`, `accept`, `reject`, and `save`. Confidence intervals are Bonferroni-adjusted over each profile's 300-comparison family (600 intervals, per-interval level `0.999917`, 241,000 bootstrap resamples).

## Inth 1.0.0 -> 1.0.1 highlights (paired medians vs baseline)

- **React (Vite SPA):** desktop banner `424 ms -> 96 ms` (#1), mobile banner `3,523 ms -> 437 ms` (#1), desktop ΔLCP `+276 ms -> +12 ms`, mobile ΔLCP `+1,788 ms -> +112 ms` (#1), added transfer `+291.5 KB -> +192.4 KB` (`+32 -> +11` requests).
- **Script tag:** desktop banner `193 ms -> 128 ms` (#2), mobile banner `2,705 ms -> 2,523 ms`, mobile ΔTBT `+79 ms -> +13 ms`, added transfer `+185.5 KB -> +178.4 KB` (`+4 -> +3` requests).
- **SSR frameworks (`manifest()`):** Inth remains #1 on banner speed across Next.js (`41 ms` / `236 ms`), Astro (`23 ms` / `267 ms`), Nuxt (`34 ms` / `242 ms`), and TanStack Start (`45 ms` / `237 ms`).

## Known gaps

- **Inth on mobile Next.js:** 14 of 15 `save` samples verified (1 sample flagged `followup:page-unresponsive`); `load`, `accept`, and `reject` verified 15/15.
- **Inth on desktop Nuxt:** 13 of 15 `accept` samples verified (2 hit transient visibility timeouts); `load`, `reject`, and `save` verified 15/15.
- Competitor gaps are unchanged from December 7 (CookieYes/Cookie Control lack `save`; Ketch `banner-missing` on mobile Next.js/Script and desktop Script/Nuxt; Osano pre-consent scripts on mobile Next.js/Nuxt and desktop React/Nuxt).
