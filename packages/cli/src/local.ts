import { spawn } from "node:child_process";
import { once } from "node:events";
import { createWriteStream } from "node:fs";
import path from "node:path";

import { workspaceRoot } from "@cookiebench/matrix";
import { hostConditions } from "@cookiebench/runner";

import type { Executor } from "./cells.ts";

const cli = path.join(import.meta.dirname, "index.ts");

/**
 * Runs cells one at a time on this machine. Measured runs share one machine
 * only in turn: the runner holds a lock while it measures.
 */
export const localExecutor: Executor = {
  concurrency: 1,
  async run(cell) {
    const log = createWriteStream(path.join(cell.directory, "run.log"));
    const child = spawn(
      process.execPath,
      [
        cli,
        "run",
        "--config",
        path.join(cell.directory, "config.json"),
        "--output",
        path.join(cell.directory, "envelope.json"),
      ],
      { cwd: workspaceRoot, stdio: ["ignore", "pipe", "pipe"] }
    );
    child.stdout.pipe(log);
    child.stderr.pipe(log);
    const [code] = (await once(child, "close")) as [number | null];
    log.end();
    return {
      attempts: 1,
      ...(code === 0 || code === 2
        ? {}
        : { error: `cookiebench run exited ${code}` }),
      host: { cpu: hostConditions().cpu },
    };
  },
};
