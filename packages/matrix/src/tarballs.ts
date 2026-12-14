import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

// `pnpm sdk pack` writes SDK tarballs here with a manifest of
// `{ package name: tarball file }`. The workspace's .pnpmfile.cjs reads the
// same file, in CommonJS, to install them; keep its path and shape in step.
const DIRECTORY = "vendor/tarballs";
const MANIFEST = "manifest.json";

export const tarballDirectory = (root: string) => path.join(root, DIRECTORY);

/** The tarball the workspace installed `name` from, if it installed one. */
export function installedTarball(name: string, root: string) {
  const file = path.join(root, DIRECTORY, MANIFEST);
  if (!existsSync(file)) {
    return;
  }
  const tarballs = JSON.parse(readFileSync(file, "utf-8")) as Record<
    string,
    string
  >;
  const tarball = tarballs[name];
  return tarball ? path.join(root, DIRECTORY, tarball) : undefined;
}

export function writeTarballManifest(
  root: string,
  tarballs: Readonly<Record<string, string>>
) {
  writeFileSync(
    path.join(root, DIRECTORY, MANIFEST),
    `${JSON.stringify(tarballs, null, 2)}\n`
  );
}
