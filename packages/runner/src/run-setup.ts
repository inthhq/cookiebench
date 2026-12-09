import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import type { RunVersionKey, Sample } from "@cookiebench/schema";
import { Effect } from "effect";
import type { Browser } from "playwright";

import type { RunConfig } from "./config.ts";
import { validateCalibrationRuntime } from "./cpu-calibration.ts";
import {
  hostResolution,
  hostResolutionArgs,
  hostResolutionEnv,
} from "./host-resolution.ts";
import {
  attempt,
  browserResource,
  measurementLock,
  productionServer,
} from "./lifecycle.ts";
import type { RunnerError } from "./lifecycle.ts";
import { currentCollectorSourceHash } from "./provenance.ts";
import { workspaceRoot } from "./workspace.ts";

const require = createRequire(import.meta.url);

// web-vitals exports no package.json subpath, so find it beside the entry.
const packageJsonPath = (name: string) =>
  name === "web-vitals"
    ? path.join(path.dirname(require.resolve(name)), "..", "package.json")
    : require.resolve(`${name}/package.json`);

export function packageVersion(name: string): string {
  try {
    return (require(packageJsonPath(name)) as { version: string }).version;
  } catch {
    return "unavailable";
  }
}

export function runtimeVersions(browser: Browser) {
  return {
    browser: browser.version(),
    effect: packageVersion("effect"),
    node: process.version,
    playwright: packageVersion("playwright"),
    "web-vitals": packageVersion("web-vitals"),
  } satisfies Record<RunVersionKey, string>;
}

/** A workspace without a lockfile records that, rather than failing the run. */
export async function lockfileHash(root?: string): Promise<string> {
  try {
    const lockfile = await readFile(
      path.join(root ?? workspaceRoot(), "pnpm-lock.yaml")
    );
    return createHash("sha256").update(lockfile).digest("hex");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "unavailable";
    }
    throw error;
  }
}

/**
 * Everything a measured run holds before its first visit: the machine-wide
 * lock, fixture servers behind any mapped hosts, one browser checked against
 * the profile's CPU calibration, and the provenance the manifest records.
 * The resources close with the caller's scope.
 */
export const prepareRun = Effect.fn("runner.prepareRun")(function* prepare(
  config: RunConfig
) {
  yield* measurementLock();
  const collectorSourceHash = yield* attempt(
    "collector-source-hash",
    currentCollectorSourceHash
  );
  const resolution = yield* hostResolution(config.fixtures);
  const started = new Set<string>();
  for (const fixture of config.fixtures) {
    if (fixture.server && !started.has(fixture.server.readinessUrl)) {
      yield* productionServer(fixture, hostResolutionEnv(resolution));
      started.add(fixture.server.readinessUrl);
    }
  }
  const browser = yield* browserResource(
    config.executablePath,
    hostResolutionArgs(resolution)
  );
  yield* validateCalibrationRuntime(
    config.profile,
    browser,
    config.executablePath
  );
  const vitalsSource = yield* attempt("collector-load", () =>
    readFile(
      path.join(
        path.dirname(require.resolve("web-vitals")),
        "web-vitals.iife.js"
      ),
      "utf-8"
    )
  );
  return {
    browser,
    collectorSourceHash,
    lockfileHash: yield* attempt("lockfile-read", () => lockfileHash()),
    vitalsSource,
  };
});

/**
 * A sample whose browser work failed before it could measure anything. It is
 * kept as evidence and is incomplete, never failed.
 */
export function infrastructureSample(
  error: RunnerError,
  sample: Pick<Sample, "fixtureId" | "iteration" | "runId" | "scenarioId"> & {
    pairId?: string;
  },
  diagnostics: Record<string, unknown>
): Sample {
  return {
    attempt: 1,
    diagnostics,
    failures: [{ code: error.code, message: error.message }],
    fixtureId: sample.fixtureId,
    id: randomUUID(),
    iteration: sample.iteration,
    measurements: [],
    ...(sample.pairId === undefined ? {} : { pairId: sample.pairId }),
    runId: sample.runId,
    scenarioId: sample.scenarioId,
    status: "incomplete",
  };
}
