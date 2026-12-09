import type {
  FixtureConfig,
  ResultEnvelope,
  Sample,
  ScenarioConfig,
} from "@cookiebench/schema";
import { expect, it } from "vitest";

import { cellStatus, summarizeCells } from "./cell.ts";

const runId = "11111111-1111-4111-8111-111111111111";
const fixture = (id: string, baseline: boolean): FixtureConfig => ({
  adapter: {
    accept: "#accept",
    banner: "#banner",
    reject: "#reject",
    stateGlobal: "state",
  },
  baseline,
  configurationHash: "config",
  deployment: {
    assets: "local",
    backend: baseline ? "none" : "remote-service",
  },
  framework: "react",
  frameworkVersion: "19",
  id,
  mode: "hosted",
  product: id,
  revision: "1",
  schemaVersion: 3,
  url: "http://localhost:3000",
  version: "1",
});
const scenario = (id: string, action: ScenarioConfig["action"]) => ({
  action,
  actionDeadlineMs: 1000,
  cache: "cold" as const,
  expectedBanner: true,
  followupOffsetMs: 100,
  id,
  input: "pointer" as const,
  navigationTimeoutMs: 1000,
  observationMs: 1500,
  readiness: "ready" as const,
  visitor: "fresh" as const,
  workload: { categories: ["analytics"], scriptCount: 1 },
});
const accept = (index: number, overrides: Partial<Sample> = {}): Sample => ({
  attempt: 1,
  diagnostics: {
    correctnessChecksCompleted: true,
    followupProbe: { diagnostics: { correctnessChecksCompleted: true } },
  },
  failures: [],
  fixtureId: "vendor",
  id: `22222222-2222-4222-8222-${String(index).padStart(12, "0")}`,
  iteration: index,
  measurements: [
    {
      key: "action.dismissed",
      method: "dom",
      status: "measured",
      unit: "ms",
      value: 100 + index,
    },
  ],
  runId,
  scenarioId: "accept",
  status: "passed",
  ...overrides,
});
const run = (samples: Sample[]): ResultEnvelope => ({
  artifacts: [],
  capabilities: [],
  fixtures: [fixture("baseline", true), fixture("vendor", false)],
  manifest: {
    collectorVersion: "v3",
    createdAt: "2026-09-27T12:00:00Z",
    environment: {},
    id: runId,
    methodologyVersion: "v3",
    profile: {
      cpuSlowdown: 1,
      deviceScaleFactor: 1,
      id: "desktop",
      isMobile: false,
      locale: "en-US",
      network: {
        downloadBytesPerSecond: 100_000,
        latencyMs: 0,
        uploadBytesPerSecond: 100_000,
      },
      region: "US",
      viewport: { height: 720, width: 1280 },
    },
    seed: 1,
    versions: {},
  },
  samples,
  scenarios: [scenario("accept", "accept"), scenario("reject", "reject")],
  schemaVersion: 3,
  status: "incomplete",
});

it("summarizes every fixture and scenario, including cells without attempts", () => {
  const cells = summarizeCells(run([accept(0), accept(1)]));
  expect(
    cells.map((cell) => [cell.fixtureId, cell.scenarioId, cell.attempts])
  ).toEqual([
    ["baseline", "accept", 0],
    ["baseline", "reject", 0],
    ["vendor", "accept", 2],
    ["vendor", "reject", 0],
  ]);
  expect(cells[2]).toMatchObject({
    deployment: { assets: "local", backend: "remote-service" },
    followupProbes: 2,
    metrics: {
      "action.dismissed": {
        censoring: { censored: 0, windowMs: 1500 },
        median: 100.5,
        unit: "ms",
        validityWarnings: [],
      },
    },
    passed: 2,
  });
  expect(cells.map(cellStatus)).toEqual([
    "unknown",
    "unknown",
    "verified",
    "unknown",
  ]);
});

it("fails a cell on any assertion and leaves it unknown without full evidence", () => {
  const failed = accept(1, {
    failures: [{ code: "incorrect-permissions", message: "Analytics on" }],
    status: "failed",
  });
  const withFailure = summarizeCells(run([accept(0), failed])).at(2);
  expect(withFailure && cellStatus(withFailure)).toBe("failed");
  const unproven = accept(1, { diagnostics: {} });
  const withoutEvidence = summarizeCells(run([accept(0), unproven])).at(2);
  expect(withoutEvidence && cellStatus(withoutEvidence)).toBe("unknown");
});
