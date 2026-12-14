# Matrix runs

A matrix run measures every fixture app's product, and every competitor on the app that hosts them, on desktop and emulated mobile. It runs in Vercel Sandboxes by default, many cells at once, and merges into one `results/<name>/summary.json`.

## Cells

A cell is one app's no-CMP baseline and the arms measured with it, in one `cookiebench run` on one machine. The runner interleaves the baseline's samples with each arm's, so every comparison pairs samples from the same machine and minutes. Cells never compare with each other directly: each row in a summary is an arm's difference from its own cell's baseline.

By default each cell holds one arm, so a full matrix is a few hundred short cells. `--arms-per-cell` puts more arms on one machine, which means fewer cells that each take longer. A cell's run time grows with the number of fixtures it interleaves.

```sh
pnpm cookiebench matrix plan                       # every cell
pnpm cookiebench matrix plan --only svelte,sveltekit --profile mobile
pnpm cookiebench matrix plan --only react --configs artifacts/configs   # also write each cell's run configuration
```

`--only` takes app directories (`with-inth-react`) or frameworks (`react`). `--arms` takes products and vendors (`inth`, `ketch`). Each cell runs the published protocol: `load`, `accept`, `reject` and `save`, 15 measured iterations after 3 warmups, seed `20261207`. `--scenario`, `--iterations` and `--warmups` override it for smoke runs.

## Running in Vercel Sandboxes

```sh
pnpm cookiebench matrix run --out artifacts/2026-12-10 --scope inth --project cookiebench --cpu-model "@ 2.90GHz"
```

It needs a Vercel CLI, 68.7 or later, logged in with access to the project (`--vercel "pnpm dlx vercel@68.9.0"` uses a pinned one). The run:

1. Packs the workspace, including any SDK tarballs, and prepares one sandbox: a frozen install, Chromium and its system libraries, and a build of every app the plan uses. It snapshots that sandbox. `--snapshot <id>` reuses an earlier snapshot instead.
2. Starts each cell in its own sandbox from the snapshot, `--concurrency` at a time (default 40), in `--region` (default `lhr1`) with no failover region.
3. With `--cpu-model`, replaces any sandbox whose CPU model lacks that text before it measures, up to `--cpu-attempts` times. Sandboxes in one region can get different CPU models. Without the check, the summary still records which cells ran on which model.
4. Runs `cookiebench run` in the background in the sandbox and polls for its exit code, so a dropped connection can't lose a measurement. A sandbox that stops answering for six polls in a row counts as lost.
5. Retries a cell after a sandbox, copy or command failure, up to `--retries` times. A measurement that ran and failed isn't retried: its envelope is the result.

Each cell writes `artifacts/<run>/cells/<id>/`: `config.json`, `envelope.json`, `run.log` and `outcome.json` (status, attempts, host CPU). Running the same command again resumes: cells with an outcome are kept. `--rerun-failed` also reruns cells that failed or left no envelope. A different plan in the same directory is refused.

## Running locally

`--local` runs the same cells on this machine, one at a time, after building each of the plan's apps once. Keep other benchmarks, builds and browser tests off the machine while it measures.

The profiles say the visitor is in the UK, and the fixture server tells server-rendered apps so. Static, single-page and script-tag apps, and every vendor, ask their backend from the browser, which places the visitor by the machine's IP. Sandbox runs default to London (`lhr1`); a local run elsewhere can see another region's policy without failing.

```sh
pnpm cookiebench matrix run --local --only with-inth-sveltekit --profile desktop --out artifacts/sveltekit
```

## Merging and publishing

```sh
pnpm cookiebench matrix merge --out artifacts/2026-12-10 --into results/2026-12-10-matrix
```

The merge summarizes each cell with the analysis package and writes `summary.json`, one row per arm and profile. Each profile's comparison family counts every comparison the plan made, measured or not, so a failed cell can't narrow the others' intervals. It refuses cells that ran different collector source, browser, Node or package versions; host CPU models may differ and are listed per row and in the conditions.

It also packs every cell's evidence into `artifacts/<run>/raw.tar.zst` and writes `results/<name>/raw.json` with the archive's SHA-256 and release name. Attach the archive to that release on the public repository with the `gh release create` command the merge prints. Write the run's README by hand: what changed, how it ran, and known gaps.

## Measuring an unpublished SDK build

The fixtures install published packages from npm. To measure SDK changes before they ship, pack them from an SDK checkout:

```sh
pnpm sdk pack ../inth            # build and pack every SDK package the fixtures use
pnpm cookiebench matrix run --local --only react --arms inth --out artifacts/sdk-change
pnpm sdk npm                     # back to the published packages
```

`pnpm sdk pack` builds the checkout's packages, packs them into `vendor/tarballs/`, and resolves them again so a pnpmfile hook installs the tarballs in their place. It rewrites `pnpm-lock.yaml` in the working tree; `pnpm sdk npm` restores it. Run configurations record each tarball's SHA-256 and the package's repository, so results say what they measured. Sandbox runs take the tarballs with them.
