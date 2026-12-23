// Switches the fixtures between SDK packages from npm and tarballs packed
// from an SDK checkout, for measuring SDK changes before they are published.
//
//   pnpm sdk pack ../inth              build, pack and install every SDK package the fixtures use
//   pnpm sdk pack ../inth --no-build   pack the packages as they are built now
//   pnpm sdk npm                       go back to the published packages
//
// Packing installs the tarballs through .pnpmfile.cjs, which rewrites
// pnpm-lock.yaml in the working tree; `pnpm sdk npm` restores it. Run
// configurations record each tarball's sha256 as the artifact's integrity.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { loadApps } from "./apps.ts";
import { tarballDirectory, writeTarballManifest } from "./tarballs.ts";
import { workspaceRoot } from "./workspace.ts";

const tarballs = tarballDirectory(workspaceRoot);
const isSdkPackage = (name: string) =>
  name === "c15t" || name.startsWith("@c15t/") || name.startsWith("@inth/");

const run = (command: string, args: string[], cwd: string) => {
  process.stdout.write(`$ ${command} ${args.join(" ")}  (${cwd})\n`);
  execFileSync(command, args, {
    cwd,
    env: { ...process.env, CI: "true" },
    stdio: "inherit",
  });
};

/** SDK packages the fixtures depend on directly. */
function fixtureSdkPackages() {
  return new Set(
    loadApps().flatMap((app) => {
      const manifest = JSON.parse(
        readFileSync(
          path.join(workspaceRoot, app.directory, "package.json"),
          "utf-8"
        )
      ) as { dependencies?: Record<string, string> };
      return Object.keys(manifest.dependencies ?? {}).filter(isSdkPackage);
    })
  );
}

/** Package directories in a checkout, by package name. */
function checkoutPackages(checkout: string) {
  const found = new Map<string, string>();
  const visit = (directory: string, depth: number) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      // Angular emits a second package.json in dist with the same name.
      if (
        !entry.isDirectory() ||
        ["node_modules", "dist"].includes(entry.name)
      ) {
        continue;
      }
      const child = path.join(directory, entry.name);
      const manifest = path.join(child, "package.json");
      if (existsSync(manifest)) {
        const { name } = JSON.parse(readFileSync(manifest, "utf-8")) as {
          name?: string;
        };
        if (name && isSdkPackage(name)) {
          found.set(name, child);
        }
      }
      if (depth > 0) {
        visit(child, depth - 1);
      }
    }
  };
  visit(path.join(checkout, "packages"), 2);
  return found;
}

function pack(checkout: string, build: boolean) {
  const available = checkoutPackages(path.resolve(checkout));
  const wanted = [...fixtureSdkPackages()].filter((name) =>
    available.has(name)
  );
  if (wanted.length === 0) {
    throw new Error(
      `${checkout} has none of the SDK packages the fixtures use.`
    );
  }
  if (build) {
    run(
      "pnpm",
      ["turbo", "run", "build", ...wanted.map((name) => `--filter=${name}...`)],
      path.resolve(checkout)
    );
  }
  rmSync(tarballs, { force: true, recursive: true });
  mkdirSync(tarballs, { recursive: true });
  const manifest: Record<string, string> = {};
  for (const name of wanted) {
    const file = `${name.replace("@", "").replace("/", "-")}.tgz`;
    run(
      "pnpm",
      ["pack", "--out", path.join(tarballs, file)],
      available.get(name) as string
    );
    manifest[name] = file;
  }
  writeTarballManifest(workspaceRoot, manifest);
  // An install keeps whatever the lockfile resolved; an update resolves these
  // packages again, which runs the pnpmfile hook that points them at the
  // tarballs.
  run("pnpm", ["update", "--recursive", ...wanted], workspaceRoot);
  process.stdout.write(
    `Installed ${wanted.length} packages from tarballs. pnpm-lock.yaml now points at them; run \`pnpm sdk npm\` before committing.\n`
  );
}

function npm() {
  rmSync(tarballs, { force: true, recursive: true });
  run("git", ["restore", "pnpm-lock.yaml"], workspaceRoot);
  run("pnpm", ["install", "--frozen-lockfile"], workspaceRoot);
}

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { "no-build": { default: false, type: "boolean" } },
});
const [command, checkout] = positionals;
if (command === "pack" && checkout) {
  pack(checkout, !values["no-build"]);
} else if (command === "npm") {
  npm();
} else {
  throw new Error(
    "Usage: pnpm sdk pack <sdk checkout> [--no-build] | pnpm sdk npm"
  );
}
