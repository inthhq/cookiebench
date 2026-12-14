import { existsSync } from "node:fs";
import path from "node:path";

let root: string | undefined;

/**
 * The CookieBench workspace root: the nearest directory above the runner that
 * holds `pnpm-workspace.yaml`. Fixture server `cwd` values are relative to it,
 * and it holds the lockfile a run records.
 */
export function workspaceRoot(): string {
  if (root !== undefined) {
    return root;
  }
  for (let directory = import.meta.dirname; ;) {
    if (existsSync(path.join(directory, "pnpm-workspace.yaml"))) {
      root = directory;
      return root;
    }
    const parent = path.dirname(directory);
    if (parent === directory) {
      throw new Error(
        `No pnpm-workspace.yaml found above ${import.meta.dirname}`
      );
    }
    directory = parent;
  }
}
