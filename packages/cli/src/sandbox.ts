// Runs cells in Vercel Sandboxes, many at once. One sandbox installs the
// workspace, Chromium and every app the plan needs, builds the apps, and is
// snapshotted; each cell then starts from that snapshot and only measures.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import { buildOutputs } from "@cookiebench/fixture-support/build-outputs";
import { buildArgs, workspaceRoot } from "@cookiebench/matrix";
import type { App } from "@cookiebench/matrix";

import { runExitError } from "./cells.ts";
import type { Executor } from "./cells.ts";

const run = promisify(execFile);
const ROOT = "/vercel/cb";
/** Region flags arrived in Vercel CLI 68.7. */
const MINIMUM_CLI = [68, 7] as const;

export interface SandboxOptions {
  /** Cells measured at once. */
  readonly concurrency: number;
  /** A sandbox whose CPU model doesn't match is replaced before it measures. */
  readonly cpuModel?: RegExp;
  /** Replacements allowed for the wrong CPU model, per cell. */
  readonly cpuAttempts: number;
  readonly project?: string;
  readonly region: string;
  /** Retries after a sandbox, copy or command failure, per cell. */
  readonly retries: number;
  readonly scope?: string;
  /** The life of one sandbox, such as `45m`. */
  readonly timeout: string;
  readonly vcpus: number;
  /** The Vercel CLI command, such as `vercel` or `pnpm dlx vercel@68.9.0`. */
  readonly vercel: readonly string[];
  readonly log: (line: string) => void;
}

// sandbox exec passes everything after the remote command to that command.
export function sandboxArgs(
  [subcommand, ...args]: [string, ...string[]],
  { scope, project }: Pick<SandboxOptions, "scope" | "project">
) {
  return [
    "sandbox",
    subcommand,
    ...(scope ? ["--scope", scope] : []),
    ...(project ? ["--project", project] : []),
    ...args,
  ];
}

// Backgrounding Bash still leaves the CLI attached until the run ends.
export function measurementCommand(name: string): [string, ...string[]] {
  return [
    "exec",
    "--detach",
    name,
    "--",
    "bash",
    "-lc",
    `cd ${ROOT} && pnpm run --silent cookiebench run --config cell.json --output envelope.json > run.log 2>&1; echo $? > exit-code`,
  ];
}

// Some CLI versions only print the ID in the success message on stderr.
export function snapshotId({
  stdout,
  stderr,
}: {
  stdout: string;
  stderr: string;
}) {
  const id = /\bsnap_[\w-]+\b/u.exec(`${stdout}\n${stderr}`)?.[0];
  if (!id) {
    throw new Error("Vercel did not return a sandbox snapshot ID.");
  }
  return id;
}

class Vercel {
  private readonly options: SandboxOptions;

  constructor(options: SandboxOptions) {
    this.options = options;
  }

  call(args: [string, ...string[]], timeoutMs = 10 * 60_000) {
    const [command, ...prefix] = this.options.vercel;
    return run(
      command as string,
      [...prefix, ...sandboxArgs(args, this.options)],
      { maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs }
    );
  }

  async checkVersion() {
    const [command, ...prefix] = this.options.vercel;
    const { stdout } = await run(command as string, [...prefix, "--version"]);
    const [major = 0, minor = 0] = (
      /(?<major>\d+)\.(?<minor>\d+)/u.exec(stdout) ?? []
    )
      .slice(1)
      .map(Number);
    if (
      major < MINIMUM_CLI[0] ||
      (major === MINIMUM_CLI[0] && minor < MINIMUM_CLI[1])
    ) {
      throw new Error(
        `Vercel CLI ${stdout.trim()} can't pick a sandbox region; use ${MINIMUM_CLI.join(".")} or later (--vercel "pnpm dlx vercel@68.9.0").`
      );
    }
  }

  create(name: string, snapshot?: string) {
    return this.call([
      "create",
      "--name",
      name,
      "--region",
      this.options.region,
      "--failover-regions",
      "none",
      "--vcpus",
      String(this.options.vcpus),
      "--timeout",
      this.options.timeout,
      ...(snapshot ? ["--snapshot", snapshot] : []),
    ]);
  }

  async exec(name: string, script: string, timeoutMs?: number) {
    const { stdout } = await this.call(
      ["exec", name, "--", "bash", "-lc", script],
      timeoutMs
    );
    return stdout.trim();
  }

  copy(from: string, to: string) {
    return this.call(["copy", from, to]);
  }

  /** Removing is cleanup: a sandbox that is already gone only gets a log line. */
  async remove(name: string) {
    await this.call(["remove", name]).catch((error: unknown) =>
      this.options.log(`[${name}] not removed: ${String(error)}`)
    );
  }
}

/** The workspace as the sandboxes get it: source, lockfile and any SDK tarballs. */
async function bundle() {
  const file = path.join(
    mkdtempSync(path.join(tmpdir(), "cookiebench-")),
    "workspace.tgz"
  );
  await run("tar", [
    "czf",
    file,
    ...[
      ".git",
      "node_modules",
      ".turbo",
      "artifacts",
      "results",
      "test-results",
      "*.tsbuildinfo",
      ...buildOutputs,
    ].map((pattern) => `--exclude=${pattern}`),
    "-C",
    workspaceRoot,
    ".",
  ]);
  return file;
}

const shortHash = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, 10);

/**
 * Prepares one sandbox with the workspace installed and the apps built, and
 * snapshots it. Returns the snapshot ID the cells start from.
 */
export async function prepareSnapshot(
  apps: readonly App[],
  options: SandboxOptions
) {
  const vercel = new Vercel(options);
  await vercel.checkVersion();
  const name = `cb-prepare-${Date.now().toString(36)}`;
  const archive = await bundle();
  options.log(`[prepare] ${name}: installing and building ${apps.length} apps`);
  await vercel.create(name);
  try {
    await vercel.copy(archive, `${name}:/tmp/workspace.tgz`);
    await vercel.exec(
      name,
      [
        "set -euo pipefail",
        `mkdir -p ${ROOT} && tar xzf /tmp/workspace.tgz -C ${ROOT} && cd ${ROOT}`,
        "CI=true pnpm install --frozen-lockfile",
        'sudo env PATH="$PATH" pnpm exec playwright install-deps chromium > /tmp/playwright-deps.log 2>&1',
        "pnpm exec playwright install chromium",
        ["pnpm", ...buildArgs(apps)].join(" "),
      ].join("\n"),
      60 * 60_000
    );
    const id = snapshotId(await vercel.call(["snapshot", name, "--stop"]));
    options.log(`[prepare] snapshot ${id}`);
    return id;
  } finally {
    await vercel.remove(name);
  }
}

export function sandboxExecutor(
  snapshot: string,
  options: SandboxOptions
): Executor {
  const vercel = new Vercel(options);
  const pollMs = 20_000;
  /** Consecutive failed polls before the sandbox counts as lost. */
  const lostAfter = 6;

  async function startOnRightCpu(base: string) {
    for (let attempt = 1; ; attempt += 1) {
      const name = `${base}-${attempt}`;
      // oxlint-disable-next-line no-await-in-loop -- Replace one sandbox at a time.
      await vercel.create(name, snapshot);
      // oxlint-disable-next-line no-await-in-loop -- The check reads this sandbox.
      const cpu = await vercel.exec(
        name,
        "grep -m1 'model name' /proc/cpuinfo | cut -d: -f2-"
      );
      if (!options.cpuModel || options.cpuModel.test(cpu)) {
        return { cpu: cpu.trim(), name };
      }
      options.log(
        `[${base}] ${cpu.trim()} doesn't match ${options.cpuModel}; replacing`
      );
      // oxlint-disable-next-line no-await-in-loop -- Remove before creating the next.
      await vercel.remove(name);
      if (attempt >= options.cpuAttempts) {
        throw new Error(
          `No sandbox with a ${options.cpuModel} CPU after ${attempt} tries.`
        );
      }
    }
  }

  async function measure(cell: Parameters<Executor["run"]>[0], base: string) {
    const { cpu, name } = await startOnRightCpu(base);
    try {
      await vercel.copy(
        path.join(cell.directory, "config.json"),
        `${name}:${ROOT}/cell.json`
      );
      await vercel.call(measurementCommand(name));
      let failedPolls = 0;
      let exitCode: number | null = null;
      for (;;) {
        // oxlint-disable-next-line no-await-in-loop -- Poll one remote file.
        await sleep(pollMs);
        try {
          // oxlint-disable-next-line no-await-in-loop -- Poll one remote file.
          const code = await vercel.exec(
            name,
            `cat ${ROOT}/exit-code 2>/dev/null || true`
          );
          failedPolls = 0;
          if (code !== "") {
            exitCode = Number(code);
            break;
          }
        } catch (error) {
          failedPolls += 1;
          if (failedPolls >= lostAfter) {
            throw new Error(`Lost ${name}`, { cause: error });
          }
        }
      }
      for (const file of ["envelope.json", "run.log"]) {
        // oxlint-disable-next-line no-await-in-loop -- Two downloads; a missing envelope is an outcome.
        await vercel
          .copy(`${name}:${ROOT}/${file}`, path.join(cell.directory, file))
          .catch((error: unknown) =>
            options.log(`[${cell.id}] no ${file}: ${String(error)}`)
          );
      }
      return { cpu, exitCode };
    } finally {
      await vercel.remove(name);
    }
  }

  return {
    concurrency: options.concurrency,
    async run(cell) {
      const base = `cb-${shortHash(cell.id)}-${Date.now().toString(36)}`;
      let lastError = "";
      for (let attempt = 1; attempt <= options.retries + 1; attempt += 1) {
        try {
          // oxlint-disable-next-line no-await-in-loop -- Retries run in turn.
          const { cpu, exitCode } = await measure(cell, `${base}-${attempt}`);
          options.log(`[${cell.id}] measured on ${cpu}`);
          return {
            attempts: attempt,
            host: { cpu },
            ...runExitError(exitCode),
          };
        } catch (error) {
          lastError = error instanceof Error ? error.message : String(error);
          options.log(`[${cell.id}] attempt ${attempt} failed: ${lastError}`);
        }
      }
      writeFileSync(path.join(cell.directory, "run.log"), `${lastError}\n`, {
        flag: "a",
      });
      return { attempts: options.retries + 1, error: lastError };
    },
  };
}
