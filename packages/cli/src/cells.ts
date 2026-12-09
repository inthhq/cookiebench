// Runs the cells of a matrix plan and keeps each cell's evidence in its own
// directory, so a run can resume, rerun failed cells, and be merged later:
//
//   <out>/plan.json                  the cells and the options that made them
//   <out>/cells/<id>/config.json     the run configuration the cell ran
//   <out>/cells/<id>/envelope.json   the runner's result
//   <out>/cells/<id>/run.log         the runner's output
//   <out>/cells/<id>/outcome.json    how the cell ended, and on which host
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import type { Cell } from "@cookiebench/matrix";
import { cellConfig } from "@cookiebench/matrix";

export type CellStatus = "passed" | "failed" | "incomplete" | "error";

export interface CellOutcome {
  readonly attempts: number;
  /** Why the cell produced no envelope, for status `error`. */
  readonly error?: string;
  readonly finishedAt: string;
  readonly host?: { readonly cpu: string };
  readonly id: string;
  readonly status: CellStatus;
}

export interface CellRun {
  readonly config: ReturnType<typeof cellConfig>;
  /** The cell's evidence directory. */
  readonly directory: string;
  readonly id: string;
}

/**
 * Runs one cell and writes `envelope.json` and `run.log` into its directory.
 * It reports an `error` only when the run left no envelope.
 */
export interface Executor {
  readonly concurrency: number;
  run(cell: CellRun): Promise<{
    readonly attempts: number;
    readonly error?: string;
    readonly host?: { readonly cpu: string };
  }>;
}

const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(file, "utf-8")) as T;
const writeJson = (file: string, value: unknown) =>
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

/** A cell's status is its envelope's; a cell without one is an error. */
function cellStatus(directory: string): CellStatus {
  const file = path.join(directory, "envelope.json");
  return existsSync(file)
    ? readJson<{ status: Exclude<CellStatus, "error"> }>(file).status
    : "error";
}

export interface RunCellsOptions {
  readonly executor: Executor;
  readonly out: string;
  /** Run cells again that ended `failed` or `error`. Passed cells never rerun. */
  readonly rerunFailed?: boolean;
  readonly onOutcome?: (outcome: CellOutcome) => void;
}

/**
 * Writes the plan, then runs every cell that has no outcome yet. A plan whose
 * cells or configurations differ from the one already in `out` is refused,
 * so one directory never mixes two plans.
 */
export async function runCells(
  cells: readonly Cell[],
  configFor: (cell: Cell) => ReturnType<typeof cellConfig>,
  options: RunCellsOptions
): Promise<CellOutcome[]> {
  const runs = cells.map((cell) => ({
    config: configFor(cell),
    directory: path.join(options.out, "cells", cell.id),
    id: cell.id,
  }));
  const plan = {
    cells: runs.map((run) => ({
      /** Comparisons the cell declares; the merge sizes each family from them. */
      candidates: run.config.fixtures.filter((fixture) => !fixture.baseline)
        .length,
      configHash: createHash("sha256")
        .update(JSON.stringify(run.config))
        .digest("hex"),
      id: run.id,
      profile: run.config.profile.isMobile ? "mobile" : "desktop",
    })),
  };
  mkdirSync(options.out, { recursive: true });
  const planFile = path.join(options.out, "plan.json");
  if (existsSync(planFile)) {
    if (JSON.stringify(readJson(planFile)) !== JSON.stringify(plan)) {
      throw new Error(
        `${planFile} holds a different plan. Use a new output directory.`
      );
    }
  } else {
    writeJson(planFile, plan);
  }
  const pending = runs.filter((run) => {
    const file = path.join(run.directory, "outcome.json");
    if (!existsSync(file)) {
      return true;
    }
    const { status } = readJson<CellOutcome>(file);
    return options.rerunFailed === true && status !== "passed";
  });
  const outcomes: CellOutcome[] = [];
  let next = 0;
  const worker = async () => {
    while (next < pending.length) {
      const run = pending[next];
      next += 1;
      if (!run) {
        return;
      }
      rmSync(run.directory, { force: true, recursive: true });
      mkdirSync(run.directory, { recursive: true });
      writeJson(path.join(run.directory, "config.json"), run.config);
      // oxlint-disable-next-line no-await-in-loop -- Each worker runs its cells in turn.
      const result = await options.executor.run(run);
      const outcome = {
        ...result,
        finishedAt: new Date().toISOString(),
        id: run.id,
        status: cellStatus(run.directory),
      };
      writeJson(path.join(run.directory, "outcome.json"), outcome);
      outcomes.push(outcome);
      options.onOutcome?.(outcome);
    }
  };
  await Promise.all(
    Array.from({ length: Math.max(1, options.executor.concurrency) }, worker)
  );
  return outcomes;
}
