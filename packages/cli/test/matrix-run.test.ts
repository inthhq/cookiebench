import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Cell, cellConfig } from "@cookiebench/matrix";
import type { ResultEnvelope, ScenarioConfig } from "@cookiebench/schema";
import { afterEach, expect, it } from "vitest";

import { runCells } from "../src/cells.ts";
import type { CellRun, Executor } from "../src/cells.ts";
import { mergeCells } from "../src/merge.ts";
import { measurementCommand, sandboxArgs, snapshotId } from "../src/sandbox.ts";

type Config = ReturnType<typeof cellConfig>;

it("asks Vercel to detach the measurement in the selected project", () => {
  const args = sandboxArgs(measurementCommand("worker"), {
    project: "cookiebench",
    scope: "inth",
  });
  expect(args).toEqual([
    "sandbox",
    "exec",
    "--scope",
    "inth",
    "--project",
    "cookiebench",
    "--detach",
    "worker",
    "--",
    "bash",
    "-lc",
    expect.stringContaining("pnpm run --silent cookiebench run"),
  ]);
});

it("reads the snapshot ID from stdout or Vercel's success message", () => {
  expect(snapshotId({ stderr: "", stdout: "snap_abc123\n" })).toBe(
    "snap_abc123"
  );
  expect(
    snapshotId({ stderr: "✔ Snapshot snap_abc123 created.\n", stdout: "" })
  ).toBe("snap_abc123");
  expect(() => snapshotId({ stderr: "Snapshot created.", stdout: "" })).toThrow(
    /snapshot ID/u
  );
});

const outs: string[] = [];
afterEach(() => {
  for (const out of outs.splice(0)) {
    rmSync(out, { force: true, recursive: true });
  }
});
const tempOut = () => {
  const out = mkdtempSync(path.join(tmpdir(), "cookiebench-matrix-"));
  outs.push(out);
  return out;
};

const load: ScenarioConfig = {
  action: "load",
  actionDeadlineMs: 5000,
  cache: "cold",
  expectedBanner: true,
  followupOffsetMs: 500,
  id: "load",
  input: "pointer",
  navigationTimeoutMs: 15_000,
  observationMs: 5000,
  readiness: "ready",
  visitor: "fresh",
  workload: { categories: ["measurement"], scriptCount: 1 },
};
const accept: ScenarioConfig = { ...load, action: "accept", id: "accept" };
const fixture = (id: string, baseline: boolean) => ({
  adapter: { accept: "#a", banner: "#b", reject: "#r", stateGlobal: "g" },
  baseline,
  configurationHash: id,
  framework: "react" as const,
  frameworkVersion: "19",
  id,
  mode: "hosted" as const,
  product: baseline ? "baseline" : id,
  revision: "1",
  schemaVersion: 3 as const,
  url: "http://127.0.0.1:4321/",
  version: "1",
});

function config(arm: string, isMobile = false): Config {
  return {
    fixtures: [fixture(`${arm}-baseline`, true), fixture(arm, false)],
    iterations: 15,
    profile: {
      cpuSlowdown: isMobile ? 4 : 1,
      deviceScaleFactor: 1,
      hasTouch: isMobile,
      id: isMobile ? "mobile" : "desktop",
      isMobile,
      locale: "en-GB",
      network: {
        downloadBytesPerSecond: 1,
        latencyMs: 0,
        uploadBytesPerSecond: 1,
      },
      region: "GB",
      userAgent: "test",
      viewport: { height: 1, width: 1 },
    },
    scenarios: [load, accept],
    seed: 1,
    warmups: 3,
  } as Config;
}

/** An envelope with 15 paired loads where the arm adds 40 ms of LCP. */
function envelope(run: CellRun, collector = "collector-a"): ResultEnvelope {
  const id = randomUUID();
  const [baseline, arm] = run.config.fixtures;
  const samples = [baseline, arm].flatMap((item, armIndex) =>
    Array.from({ length: 15 }, (_, iteration) => ({
      attempt: 0,
      failures: [],
      fixtureId: item?.id ?? "",
      id: randomUUID(),
      iteration,
      measurements: [
        {
          key: "page.lcp",
          method: "native-lcp",
          status: "measured" as const,
          unit: "ms" as const,
          value: 1000 + armIndex * 40 + iteration,
        },
      ],
      pairId: `pair-${iteration}`,
      runId: id,
      scenarioId: "load",
      status: "passed" as const,
    }))
  );
  return {
    artifacts: [],
    capabilities: [],
    fixtures: run.config.fixtures,
    manifest: {
      collectorVersion: "v3",
      createdAt: "2026-12-09T12:00:00Z",
      environment: {
        collectorSourceHash: collector,
        cpu: "Test CPU",
        platform: "linux",
        release: "1",
      },
      id,
      methodologyVersion: "v3",
      profile: run.config.profile,
      seed: 1,
      versions: { browser: "153" },
    },
    samples,
    scenarios: run.config.scenarios,
    schemaVersion: 3,
    status: "passed",
  } as ResultEnvelope;
}

/** Writes an envelope for every cell except those it is told to fail. */
function fakeExecutor(
  fail: ReadonlySet<string> = new Set(),
  collector: (id: string) => string = () => "collector-a"
) {
  const ran: string[] = [];
  const executor: Executor = {
    concurrency: 2,
    run(run) {
      ran.push(run.id);
      if (fail.has(run.id)) {
        return Promise.resolve({ attempts: 1, error: "exited 1" });
      }
      writeFileSync(
        path.join(run.directory, "envelope.json"),
        JSON.stringify(envelope(run, collector(run.id)))
      );
      return Promise.resolve({ attempts: 1 });
    },
  };
  return { executor, ran };
}

const cell = (id: string, profile: "desktop" | "mobile" = "desktop") =>
  ({ id, profile }) as unknown as Cell;
const configs: Record<string, Config> = {
  a: config("a"),
  b: config("b"),
  c: config("c"),
  m: config("m", true),
};
const configFor = (item: Cell) => configs[item.id] as Config;

it("sizes each profile's family from every planned comparison, including a cell that failed", async () => {
  const out = tempOut();
  const cells = [cell("a"), cell("b"), cell("c"), cell("m", "mobile")];
  const { executor } = fakeExecutor(new Set(["c"]));
  const outcomes = await runCells(cells, configFor, { executor, out });
  expect(
    Object.fromEntries(outcomes.map((outcome) => [outcome.id, outcome.status]))
  ).toEqual({ a: "passed", b: "passed", c: "error", m: "passed" });

  const summary = mergeCells(out, "test-run") as Record<
    string,
    {
      conditions: { comparisonFamily: { comparisons: number; id: string } };
      rows: { fixture: string; load: { baselineFixture: string } }[];
    }
  >;
  // One paired load per cell, five published load metrics.
  expect(summary.desktop?.conditions.comparisonFamily).toEqual({
    comparisons: 15,
    id: "test-run-desktop",
  });
  expect(summary.mobile?.conditions.comparisonFamily.comparisons).toBe(5);
  expect(
    summary.desktop?.rows.map((row) => [row.fixture, row.load.baselineFixture])
  ).toEqual([
    ["a", "a-baseline"],
    ["b", "b-baseline"],
  ]);
});

it("keeps the app variant and fixture identity in merged rows", async () => {
  const out = tempOut();
  const cells = [
    cell("astro.inth.desktop.a"),
    cell("astro-static.inth.desktop.a"),
  ];
  const { executor } = fakeExecutor();
  await runCells(cells, () => config("a"), { executor, out });
  const summary = mergeCells(out, "variants");
  expect(summary.desktop?.rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        app: "astro-static",
        configurationHash: "a",
        revision: "1",
      }),
      expect.objectContaining({
        app: "astro",
        configurationHash: "a",
        revision: "1",
      }),
    ])
  );
});

it("refuses to merge cells measured with different collectors", async () => {
  const out = tempOut();
  const { executor } = fakeExecutor(new Set(), (id) =>
    id === "b" ? "collector-b" : "collector-a"
  );
  await runCells([cell("a"), cell("b")], configFor, { executor, out });
  expect(() => mergeCells(out, "test-run")).toThrow(
    /disagree on the collector/u
  );
});

it("resumes a run, reruns only failed cells when asked, and refuses a different plan", async () => {
  const out = tempOut();
  const cells = [cell("a"), cell("b")];
  const first = fakeExecutor(new Set(["b"]));
  await runCells(cells, configFor, { executor: first.executor, out });

  const resumed = fakeExecutor();
  await runCells(cells, configFor, { executor: resumed.executor, out });
  expect(resumed.ran).toEqual([]);

  const rerun = fakeExecutor();
  await runCells(cells, configFor, {
    executor: rerun.executor,
    out,
    rerunFailed: true,
  });
  expect(rerun.ran).toEqual(["b"]);
  expect(
    JSON.parse(readFileSync(path.join(out, "cells/b/outcome.json"), "utf-8"))
      .status
  ).toBe("passed");

  await expect(
    runCells([cell("a")], configFor, { executor: rerun.executor, out })
  ).rejects.toThrow(/different plan/u);
});
