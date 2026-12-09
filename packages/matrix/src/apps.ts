import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  productAdapters,
  vendors,
} from "@cookiebench/fixture-support/products";
import type { Product, Vendor } from "@cookiebench/fixture-support/products";
import { DeploymentMode, Framework } from "@cookiebench/schema";
import { Schema } from "effect";

import { workspaceRoot } from "./workspace.ts";

const Text = Schema.String.check(Schema.isMinLength(1));

/**
 * A fixture app's `cookiebench.json`: what only this app knows. Everything a
 * run needs beyond this comes from the profile, the scenario catalog and the
 * product and vendor registry in fixture-support.
 */
const AppManifest = Schema.Struct({
  /** Selectors that differ from the product's adapter. */
  adapter: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  baselinePath: Text,
  framework: Framework,
  mode: DeploymentMode,
  port: Schema.Number.check(
    Schema.isInt(),
    Schema.isGreaterThan(1023),
    Schema.isLessThan(65_536)
  ),
  product: Schema.Literals(Object.keys(productAdapters) as Product[]),
  revision: Text,
  /** The package whose version and integrity identify the product arm. */
  sdk: Text,
  serve: Schema.Union([
    Schema.Struct({ static: Text }),
    Schema.Struct({
      baselineEntry: Schema.optionalKey(Text),
      command: Schema.Array(Text).check(Schema.isMinLength(1)),
    }),
  ]),
  /** Present on the one app per framework whose baseline hosts the vendors. */
  vendors: Schema.optionalKey(
    Schema.Struct({
      afterHydration: Schema.optionalKey(
        Schema.Array(Schema.Literals(Object.keys(vendors) as Vendor[]))
      ),
    })
  ),
});

export type App = typeof AppManifest.Type & {
  /** Directory relative to the workspace root, such as `benchmarks/with-inth-react`. */
  readonly directory: string;
  /** The directory name without `with-<product>-`, such as `react` or `svelte-spa`. */
  readonly name: string;
};

const decodeManifest = Schema.decodeUnknownSync(AppManifest, {
  onExcessProperty: "error",
});

export function loadApps(root = workspaceRoot): App[] {
  const benchmarks = path.join(root, "benchmarks");
  return readdirSync(benchmarks, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(path.join(benchmarks, entry.name, "cookiebench.json"))
    )
    .map((entry) => {
      const file = path.join(benchmarks, entry.name, "cookiebench.json");
      const manifest = decodeManifest(JSON.parse(readFileSync(file, "utf-8")));
      const prefix = `with-${manifest.product}-`;
      if (!entry.name.startsWith(prefix)) {
        throw new Error(`${file}: the directory must start with ${prefix}.`);
      }
      return {
        ...manifest,
        directory: path.posix.join("benchmarks", entry.name),
        name: entry.name.slice(prefix.length),
      };
    })
    .toSorted((a, b) => a.directory.localeCompare(b.directory));
}

export interface Artifact {
  /** An npm `sha512-…` integrity, or `sha256-…` of a packed tarball. */
  readonly integrity: string;
  readonly sourceUrl: string;
  readonly version: string;
}

const escapeRegExp = (value: string) =>
  value.replaceAll(/[$()*+.?[\\\]^{|}]/gu, "\\$&");

/** The tarball a tarball install used for `name`, if the workspace has one. */
function tarballFor(name: string, root: string) {
  const file = path.join(root, "vendor/tarballs/manifest.json");
  if (!existsSync(file)) {
    return;
  }
  const tarballs = JSON.parse(readFileSync(file, "utf-8")) as Record<
    string,
    string
  >;
  const tarball = tarballs[name];
  return tarball ? path.join(root, "vendor/tarballs", tarball) : undefined;
}

/**
 * A package the app depends on directly: its version from the installed
 * manifest, and its integrity from the lockfile, or from the tarball the
 * workspace installed it from (`pnpm cookiebench sdk tarballs`).
 */
export function installedArtifact(
  app: Pick<App, "directory">,
  name: string,
  root = workspaceRoot
): Artifact {
  // pnpm links every direct dependency into the app's own node_modules.
  const manifest = JSON.parse(
    readFileSync(
      path.join(root, app.directory, "node_modules", name, "package.json"),
      "utf-8"
    )
  ) as { repository?: string | { url?: string }; version: string };
  const tarball = tarballFor(name, root);
  if (tarball) {
    const repository =
      typeof manifest.repository === "string"
        ? manifest.repository
        : manifest.repository?.url;
    return {
      integrity: `sha256-${createHash("sha256").update(readFileSync(tarball)).digest("hex")}`,
      // A packed checkout has no registry URL; its repository says where it came from.
      sourceUrl:
        repository?.replace(/^git\+/u, "").replace(/\.git$/u, "") ??
        "https://github.com/inthhq/cookiebench",
      version: manifest.version,
    };
  }
  const key = `${name}@${manifest.version}`;
  const lockfile = readFileSync(path.join(root, "pnpm-lock.yaml"), "utf-8");
  const integrity = new RegExp(
    `^  '?${escapeRegExp(key)}'?:\\n    resolution: \\{integrity: ([^}]+)\\}`,
    "mu"
  ).exec(lockfile)?.[1];
  if (!integrity) {
    throw new Error(`pnpm-lock.yaml has no resolution for ${key}.`);
  }
  const bare = name.split("/").at(-1);
  return {
    integrity,
    sourceUrl: `https://registry.npmjs.org/${name}/-/${bare}-${manifest.version}.tgz`,
    version: manifest.version,
  };
}

/** The turbo build of these apps, run once before their cells skip their own builds. */
export function buildArgs(apps: readonly Pick<App, "directory">[]): string[] {
  return [
    "exec",
    "turbo",
    "run",
    "build",
    ...apps.map((app) => `--filter=./${app.directory}`),
  ];
}
