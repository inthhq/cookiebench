import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { buildOutputs } from "@cookiebench/fixture-support/build-outputs";
import { serveScript } from "@cookiebench/fixture-support/serve-args";
import type { FixtureConfig, ScenarioConfig } from "@cookiebench/schema";

const excluded = new Set<string>(["node_modules", ".turbo", ...buildOutputs]);
export function sourceHash(directory: string): string {
  const hash = createHash("sha256");
  const visit = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true }).toSorted(
      (a, b) => a.name.localeCompare(b.name)
    )) {
      if (
        (path.basename(current) === "public" && entry.name === "vendor") ||
        excluded.has(entry.name) ||
        entry.name.endsWith(".tsbuildinfo")
      ) {
        continue;
      }
      const absolute = path.join(current, entry.name);
      if (entry.isDirectory()) {
        visit(absolute);
      } else if (entry.isFile()) {
        hash.update(path.relative(directory, absolute));
        hash.update("\0");
        const contents = readFileSync(absolute);
        hash.update(String(contents.byteLength));
        hash.update("\0");
        hash.update(contents);
        hash.update("\0");
      }
    }
  };
  visit(directory);
  return hash.digest("hex");
}
/** Where a fixture's source lives when the registry has no other URL for it. */
export const COOKIEBENCH_SOURCE_URL = "https://github.com/inthhq/cookiebench";

/** fixture-support's own source, which every fixture's page and server share. */
const supportDirectory = path.resolve(path.dirname(serveScript), "..");

/**
 * The row with its provenance and a configuration hash over the row, the
 * scenarios, the artifact, the lockfile, and the source of both the app and
 * fixture-support, so any change to what runs changes the hash.
 */
export function withProvenance(
  row: Omit<FixtureConfig, "configurationHash" | "provenance">,
  scenarios: readonly ScenarioConfig[],
  artifact: { readonly integrity: string; readonly sourceUrl: string },
  workspaceRoot: string
): FixtureConfig {
  const directory = row.server?.cwd;
  if (!directory) {
    throw new Error("Local fixture provenance requires a source directory.");
  }
  const provenance = {
    artifactIntegrity: artifact.integrity,
    lockfileHash: createHash("sha256")
      .update(readFileSync(path.join(workspaceRoot, "pnpm-lock.yaml")))
      .digest("hex"),
    sourceUrl: artifact.sourceUrl,
  };
  const configurationHash = createHash("sha256")
    .update(
      JSON.stringify({
        configuration: row,
        fixtureSource: sourceHash(path.resolve(workspaceRoot, directory)),
        provenance,
        scenarios,
        supportSource: sourceHash(supportDirectory),
      })
    )
    .digest("hex");
  return { ...row, configurationHash, provenance };
}
