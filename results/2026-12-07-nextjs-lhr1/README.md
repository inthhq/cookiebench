# Next.js CMP matrix, December 7 2026 (London sandboxes)

Ten CMPs on Next.js 16.0.7, desktop and mobile: Inth `1.0.0`, Cookie Control, CookieYes, Didomi, Enzuzo, iubenda, Ketch, OneTrust, Osano and Usercentrics. Inth runs in build-time manifest mode against its hosted backend (`https://benchmarks-inth.inth.app`).

Every CMP and profile ran in its own Vercel Sandbox in London (`lhr1`, 4 vCPU, 8 GB RAM, Linux `6.18.56`, Chromium `153.0.8010.12`, Node `v24.23.0`), paired beside the no-CMP Next.js baseline on the same VM so differences are always within-machine. Desktop and mobile sandboxes ran concurrently from a shared base snapshot with failover disabled (`--failover-regions none`), keeping all traffic on GB egress IPs.

Each cell ran 15 measured iterations and 3 warmups across all four scenarios (`load`, `accept`, `reject`, `save`) with seed `20261207` and collector hash `f359851e4f7b15d549e882d641cd3205f71af1a18aebd8f02f4fc5b2eb21eb1d` (`cookiebench-v3.2.4`).

| Profile | CPU | Network | Load window |
| --- | --- | --- | --- |
| Desktop | 1x | 12.5 MB/s, 0 ms latency | 5 s |
| Mobile | 4x slowdown | 200 KB/s down, 150 ms latency | 10 s |

## Rebuild summary

`summary.json` is built directly from `reports/` without starting browsers:

```sh
node results/2026-12-07-nextjs-lhr1/summarize.mjs > results/2026-12-07-nextjs-lhr1/summary.json
```

## Known gaps

- **No save flow:** CookieYes and Cookie Control have no granular save-preferences flow, so `save` reads `unsupported-action` on both desktop and mobile.
- **Ketch on mobile:** the banner did not appear within the 10 s mobile load window on any of the 15 visits (`banner-missing`), consistent with its +402 KB payload over the 200 KB/s link.
- **Osano on mobile:** both controlled scripts executed before consent (~1.7 s after load, `forbidden-script-execution` and `forbidden-server-egress`) on all 15 load visits, so the collector excluded all load timings; `accept`, `reject`, and `save` timed out waiting for the accept/preference controls.
