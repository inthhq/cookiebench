import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import {
  buildArgs,
  cellConfig,
  loadApps,
  planMatrix,
  workspaceRoot,
} from "@cookiebench/matrix";
import type { Cell, ProfileName } from "@cookiebench/matrix";

import { runCells } from "./cells.ts";
import { integer } from "./integer.ts";
import { localExecutor } from "./local.ts";
import { mergeCells } from "./merge.ts";
import { prepareSnapshot, sandboxExecutor } from "./sandbox.ts";

export const MATRIX_HELP = `cookiebench matrix plan [filters] [--configs <dir>]
cookiebench matrix run --out <dir> [filters] [--local] [--rerun-failed]
cookiebench matrix merge --out <dir> --into results/<name>

merge writes results/<name>/summary.json from every measured cell, and packs
the cells' raw evidence into <dir>/raw.tar.zst for the release named in
results/<name>/raw.json.

plan lists the cells; --configs also writes each cell's run configuration
to <dir>/<cell>.json for \`cookiebench run --config\`.

Filters:
  --only <names>         Apps (with-inth-react) or frameworks (react), comma-separated
  --arms <names>         Products or vendors (inth, ketch), comma-separated
  --profile <name>       desktop or mobile; repeat for both (default: both)
  --arms-per-cell <n>    Arms that share a machine with their baseline (default 1)
  --scenario <id>        Scenario to run; repeat (default: the published protocol)
  --iterations <n>, --warmups <n>

run measures in Vercel Sandboxes by default, one cell per sandbox:
  --region <id>          Default lhr1
  --vcpus <n>            Default 4
  --timeout <duration>   Life of each sandbox, default 45m
  --concurrency <n>      Sandboxes at once, default 40
  --cpu-model <text>     Replace a sandbox whose CPU model lacks this text
  --cpu-attempts <n>     Replacements per cell for --cpu-model, default 5
  --retries <n>          Retries after a sandbox failure, default 2
  --snapshot <id>        Start from this snapshot instead of preparing one
  --scope, --project     Vercel team and project
  --vercel <command>     Vercel CLI command, default "vercel" (68.7 or later)
  --local                Measure here instead, one cell at a time

Rerunning the same command with the same --out resumes: finished cells are
kept. --rerun-failed also reruns cells that failed or left no result.`;

const log = (line: string) => process.stderr.write(`${line}\n`);
const list = (value: string | undefined) =>
  value
    ?.split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

function merge(out: string, into: string, print: (value: unknown) => void) {
  const name = path.basename(into);
  const summary = mergeCells(out, name);
  mkdirSync(into, { recursive: true });
  writeFileSync(
    path.join(into, "summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`
  );
  const archive = path.join(out, "raw.tar.zst");
  execFileSync("tar", [
    "--zstd",
    "-cf",
    archive,
    "-C",
    out,
    "plan.json",
    "cells",
  ]);
  const raw = {
    archive: "raw.tar.zst",
    release: `results-${name}`,
    sha256: createHash("sha256").update(readFileSync(archive)).digest("hex"),
  };
  writeFileSync(
    path.join(into, "raw.json"),
    `${JSON.stringify(raw, null, 2)}\n`
  );
  print({
    archive,
    publish: `gh release create ${raw.release} ${archive} --repo inthhq/cookiebench --title "${name} raw data" --notes "Raw evidence for results/${name}. sha256 ${raw.sha256}"`,
    summary: path.join(into, "summary.json"),
  });
  return 0;
}

export async function matrixCommand(
  args: readonly string[],
  print: (value: unknown) => void
): Promise<number> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: [...args],
    options: {
      arms: { type: "string" },
      "arms-per-cell": { type: "string" },
      concurrency: { type: "string" },
      configs: { type: "string" },
      "cpu-attempts": { type: "string" },
      "cpu-model": { type: "string" },
      into: { type: "string" },
      iterations: { type: "string" },
      local: { default: false, type: "boolean" },
      only: { type: "string" },
      out: { type: "string" },
      profile: { multiple: true, type: "string" },
      project: { type: "string" },
      region: { default: "lhr1", type: "string" },
      "rerun-failed": { default: false, type: "boolean" },
      retries: { type: "string" },
      scenario: { multiple: true, type: "string" },
      scope: { type: "string" },
      snapshot: { type: "string" },
      timeout: { default: "45m", type: "string" },
      vcpus: { type: "string" },
      vercel: { default: "vercel", type: "string" },
      warmups: { type: "string" },
    },
  });
  const [subcommand] = positionals;
  if (subcommand === "merge") {
    if (!values.out || !values.into) {
      print({ error: MATRIX_HELP });
      return 1;
    }
    return merge(path.resolve(values.out), path.resolve(values.into), print);
  }
  const cells = planMatrix({
    arms: list(values.arms),
    armsPerCell: integer(values["arms-per-cell"], 1, 1, "--arms-per-cell"),
    only: list(values.only),
    profiles: values.profile as ProfileName[] | undefined,
  });
  const configFor = (cell: Cell, prebuilt: boolean) =>
    cellConfig({
      ...cell,
      prebuilt,
      ...(values.scenario ? { scenarios: values.scenario } : {}),
      ...(values.iterations
        ? { iterations: integer(values.iterations, 0, 1, "--iterations") }
        : {}),
      ...(values.warmups
        ? { warmups: integer(values.warmups, 0, 0, "--warmups") }
        : {}),
    });
  if (subcommand === "plan") {
    if (values.configs) {
      mkdirSync(values.configs, { recursive: true });
      for (const cell of cells) {
        writeFileSync(
          path.join(values.configs, `${cell.id}.json`),
          `${JSON.stringify(configFor(cell, false), null, 2)}\n`
        );
      }
    }
    print({ cells: cells.map((cell) => cell.id), count: cells.length });
    return 0;
  }
  if (subcommand !== "run" || !values.out) {
    print({ error: MATRIX_HELP });
    return 1;
  }
  const out = path.resolve(values.out);
  const apps = loadApps().filter((app) =>
    cells.some((cell) => cell.app.directory === app.directory)
  );
  let executor = localExecutor;
  if (values.local) {
    execFileSync("pnpm", buildArgs(apps), {
      cwd: workspaceRoot,
      stdio: ["ignore", "inherit", "inherit"],
    });
  } else {
    const options = {
      concurrency: integer(values.concurrency, 40, 1, "--concurrency"),
      cpuAttempts: integer(values["cpu-attempts"], 5, 1, "--cpu-attempts"),
      ...(values["cpu-model"]
        ? {
            cpuModel: new RegExp(
              values["cpu-model"].replaceAll(/[$()*+.?[\\\]^{|}]/gu, "\\$&"),
              "u"
            ),
          }
        : {}),
      log,
      ...(values.project ? { project: values.project } : {}),
      region: values.region,
      retries: integer(values.retries, 2, 0, "--retries"),
      ...(values.scope ? { scope: values.scope } : {}),
      timeout: values.timeout,
      vcpus: integer(values.vcpus, 4, 1, "--vcpus"),
      vercel: values.vercel.split(" "),
    };
    const snapshot = values.snapshot ?? (await prepareSnapshot(apps, options));
    executor = sandboxExecutor(snapshot, options);
  }
  const outcomes = await runCells(cells, (cell) => configFor(cell, true), {
    executor,
    onOutcome: (outcome) => log(`[${outcome.id}] ${outcome.status}`),
    out,
    rerunFailed: values["rerun-failed"],
  });
  const counts = Object.groupBy(outcomes, (outcome) => outcome.status);
  print({
    out,
    ran: outcomes.length,
    ...Object.fromEntries(
      Object.entries(counts).map(([status, entries]) => [
        status,
        entries?.length,
      ])
    ),
  });
  return outcomes.every((outcome) => outcome.status === "passed") ? 0 : 2;
}
