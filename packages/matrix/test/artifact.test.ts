import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { FixtureConfig } from "@cookiebench/schema";
import { Schema } from "effect";
import { afterEach, expect, it } from "vitest";

import { installedArtifact } from "../src/index.ts";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

function workspace(repository: unknown) {
  const root = mkdtempSync(path.join(tmpdir(), "cookiebench-artifact-"));
  roots.push(root);
  const installed = path.join(root, "benchmarks/app/node_modules/@inth/react");
  mkdirSync(installed, { recursive: true });
  writeFileSync(
    path.join(installed, "package.json"),
    JSON.stringify({ name: "@inth/react", repository, version: "1.0.3" })
  );
  writeFileSync(
    path.join(root, "pnpm-lock.yaml"),
    "packages:\n\n  '@inth/react@1.0.3':\n    resolution: {integrity: sha512-npm}\n"
  );
  return root;
}

it("identifies an npm package by its lockfile integrity and registry tarball", () => {
  const root = workspace("https://github.com/inthhq/inth");
  expect(
    installedArtifact({ directory: "benchmarks/app" }, "@inth/react", root)
  ).toEqual({
    integrity: "sha512-npm",
    sourceUrl: "https://registry.npmjs.org/@inth/react/-/react-1.0.3.tgz",
    version: "1.0.3",
  });
});

it("identifies a packed SDK by its tarball's hash and repository, in a form fixtures accept", () => {
  const root = workspace({
    type: "git",
    url: "git+https://github.com/inthhq/inth.git",
  });
  const tarballs = path.join(root, "vendor/tarballs");
  mkdirSync(tarballs, { recursive: true });
  writeFileSync(path.join(tarballs, "inth-react.tgz"), "packed bytes");
  writeFileSync(
    path.join(tarballs, "manifest.json"),
    JSON.stringify({ "@inth/react": "inth-react.tgz" })
  );
  const artifact = installedArtifact(
    { directory: "benchmarks/app" },
    "@inth/react",
    root
  );
  expect(artifact).toEqual({
    integrity: `sha256-${createHash("sha256").update("packed bytes").digest("hex")}`,
    sourceUrl: "https://github.com/inthhq/inth",
    version: "1.0.3",
  });
  expect(() =>
    Schema.decodeUnknownSync(FixtureConfig)({
      adapter: { accept: "#a", banner: "#b", reject: "#r", stateGlobal: "g" },
      baseline: false,
      configurationHash: "x",
      framework: "react",
      frameworkVersion: "19",
      id: "react-inth",
      mode: "hosted",
      product: "inth",
      provenance: {
        artifactIntegrity: artifact.integrity,
        lockfileHash: "0".repeat(64),
        sourceUrl: artifact.sourceUrl,
      },
      revision: "test",
      schemaVersion: 3,
      url: "http://127.0.0.1:4321/",
      version: artifact.version,
    })
  ).not.toThrow();
});
