import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import type { FixtureConfig, ScenarioConfig } from "@cookiebench/schema";
import { afterEach, expect, it } from "vitest";

import { finalizeFixture, sourceHash } from "./provenance.ts";

const finalize = (
  fixture: FixtureConfig,
  scenarios: readonly ScenarioConfig[]
) =>
  finalizeFixture(
    fixture,
    scenarios,
    "sha512-test-artifact",
    "https://registry.npmjs.org/example.tgz"
  );

const temporary: string[] = [];
afterEach(() => {
  for (const directory of temporary.splice(0)) {
    rmSync(directory, { force: true, recursive: true });
  }
});
function fixtureDirectory() {
  const directory = mkdtempSync(path.join(tmpdir(), "cookiebench-provenance-"));
  temporary.push(directory);
  writeFileSync(
    path.join(directory, "main.ts"),
    'export const selector = "#accept";'
  );
  return directory;
}
it("changes the source hash for implementation changes", () => {
  const directory = fixtureDirectory();
  const before = sourceHash(directory);
  writeFileSync(
    path.join(directory, "main.ts"),
    'export const selector = "#reject";'
  );
  expect(sourceHash(directory)).not.toBe(before);
});
it("ignores generated payloads while retaining authored public assets", () => {
  const directory = fixtureDirectory();
  mkdirSync(path.join(directory, "public/vendor"), { recursive: true });
  const before = sourceHash(directory);
  writeFileSync(
    path.join(directory, "public/vendor/c15t.js"),
    "generated payload"
  );
  expect(sourceHash(directory)).toBe(before);
  writeFileSync(
    path.join(directory, "public/style.css"),
    "body { color: black }"
  );
  expect(sourceHash(directory)).not.toBe(before);
});
const load = {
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
  workload: { categories: ["measurement", "marketing"], scriptCount: 2 },
} as const satisfies ScenarioConfig;
it("includes adapters and scenario protocol in the configuration hash", () => {
  const directory = fixtureDirectory();
  const fixture = {
    adapter: {
      accept: "#accept",
      banner: "#banner",
      reject: "#reject",
      stateGlobal: "__cookiebench",
    },
    baseline: false,
    configurationHash: "",
    framework: "vue",
    frameworkVersion: "3.5.43",
    id: "vue-example",
    mode: "hosted",
    product: "example",
    revision: "test",
    schemaVersion: 3,
    server: {
      cwd: directory,
      readinessTimeoutMs: 1000,
      readinessUrl: "http://127.0.0.1:4313/health",
      start: { args: [], command: "node" },
    },
    url: "http://127.0.0.1:4313/",
    version: "1.0.0",
  } as const satisfies FixtureConfig;
  const scenarios = [load];
  expect(
    finalize(
      { ...fixture, adapter: { ...fixture.adapter, accept: "#other" } },
      scenarios
    ).configurationHash
  ).not.toBe(finalize(fixture, scenarios).configurationHash);
  expect(
    finalize(fixture, [{ ...load, observationMs: 3000 }]).configurationHash
  ).not.toBe(finalize(fixture, scenarios).configurationHash);
});
