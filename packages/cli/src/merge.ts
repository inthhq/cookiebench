// Merges the cells of a matrix run into one summary.json, with each
// comparison's interval adjusted over every comparison the run makes on that
// profile. Cells may run on different machines; each pairs its arms with the
// baseline it measured, and the summary records every host CPU it saw.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  cellStatus,
  compareResults,
  isPairedLoad,
  summarizeCells,
} from "@cookiebench/analysis";
import type { CellSummary } from "@cookiebench/analysis";
import type { ProfileName } from "@cookiebench/matrix";
import { COMPARED_LOAD_METRICS, decodeResult } from "@cookiebench/schema";
import type { ResultEnvelope } from "@cookiebench/schema";

import type { CellOutcome } from "./cells.ts";

/** Load metrics each row reports for the CMP and its baseline. */
const LOAD_METRICS = [
  "banner.visible",
  "consent.resolution",
  "initial.decoded-body",
  "initial.long-task-blocking",
  "initial.requests",
  "initial.third-party-requests",
  "initial.transfer",
  "page.cls",
  "page.fcp",
  "page.lcp",
  "page.primary-content-paint",
  "page.ttfb",
] as const;

interface Cell {
  readonly envelope: ResultEnvelope;
  readonly outcome: CellOutcome;
}

const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(file, "utf-8")) as T;
const median = (cell: CellSummary | undefined, key: string) =>
  cell?.metrics[key]?.median ?? null;

function readCells(out: string): Cell[] {
  const directory = path.join(out, "cells");
  return readdirSync(directory)
    .filter((id) => existsSync(path.join(directory, id, "envelope.json")))
    .map((id) => ({
      envelope: decodeResult(
        readJson(path.join(directory, id, "envelope.json"))
      ),
      outcome: readJson<CellOutcome>(path.join(directory, id, "outcome.json")),
    }));
}

/** The scenario whose baseline and candidate samples pair, which rows report as `load`. */
function pairedLoadScenario(envelope: ResultEnvelope) {
  const [scenario, ...others] = envelope.scenarios.filter(isPairedLoad);
  if (!scenario || others.length > 0) {
    throw new Error(
      `A summary row reports one paired load; cell ${envelope.manifest.id} has ${others.length + (scenario ? 1 : 0)}.`
    );
  }
  return scenario.id;
}

/** One value every cell of a profile must share, or the merge stops. */
function shared<T>(
  cells: readonly Cell[],
  label: string,
  pick: (cell: Cell) => T
) {
  const values = new Set(cells.map((cell) => JSON.stringify(pick(cell))));
  if (values.size > 1) {
    throw new Error(
      `Cells disagree on ${label}: ${[...values].join(" vs ")}. Rerun them with one collector and browser.`
    );
  }
  return pick(cells[0] as Cell);
}

function lcpRoles(cell: CellSummary | undefined) {
  const roles = {
    banner: 0,
    content: 0,
    missing: cell?.lcpAttribution.missing ?? 0,
    other: 0,
  };
  for (const element of cell?.lcpAttribution.elements ?? []) {
    const role =
      element.role === "banner" || element.role === "content"
        ? element.role
        : "other";
    roles[role] += element.samples;
  }
  return roles;
}

function rows(cell: Cell, family: { comparisons: number; id: string }) {
  const { envelope } = cell;
  const summaries = summarizeCells(envelope);
  const loadId = pairedLoadScenario(envelope);
  const baseline = summaries.find(
    (entry) => entry.baseline && entry.scenarioId === loadId
  );
  const analyses = COMPARED_LOAD_METRICS.map(
    (metric) => [metric, compareResults(envelope, metric, { family })] as const
  );
  return envelope.fixtures
    .filter((fixture) => !fixture.baseline)
    .map((fixture) => {
      const own = summaries.filter((entry) => entry.fixtureId === fixture.id);
      const load = own.find((entry) => entry.scenarioId === loadId);
      return {
        // The first cell ID segment is the app name, shared across
        // products but distinct for astro and astro-static.
        app: cell.outcome.id.split(".")[0],
        cell: cell.outcome.id,
        configurationHash: fixture.configurationHash,
        fixture: fixture.id,
        flows: Object.fromEntries(
          own.map((entry) => [
            entry.scenarioId,
            {
              followupInputToNextPaint: median(
                entry,
                "action.followup-input-to-next-paint"
              ),
              followupInputToNextPaintExcluded:
                (entry.metrics["action.followup-input-to-next-paint"]
                  ?.excluded ?? 0) > 0,
              inputToNextPaint: median(entry, "action.input-to-next-paint"),
              inputToNextPaintExcluded:
                (entry.metrics["action.input-to-next-paint"]?.excluded ?? 0) >
                0,
              reasons: entry.correctness.reasons,
              status: cellStatus(entry),
            },
          ])
        ),
        framework: fixture.framework,
        host: { cpu: envelope.manifest.environment.cpu ?? "unavailable" },
        load: {
          baseline: Object.fromEntries(
            LOAD_METRICS.map((key) => [key, median(baseline, key)])
          ),
          baselineFixture: baseline?.fixtureId ?? null,
          comparisons: Object.fromEntries(
            analyses.map(([key, analysis]) => {
              const found = analysis.comparisons.find(
                (entry) =>
                  entry.scenarioId === loadId &&
                  entry.candidateFixtureId === fixture.id
              );
              const interval = found?.eligible
                ? found.paired?.confidenceInterval
                : null;
              return [
                key,
                found
                  ? {
                      conclusion: found.paired?.conclusion ?? null,
                      delta: found.paired?.medianDifference ?? null,
                      eligibilityReasons: found.eligibilityReasons,
                      eligible: found.eligible,
                      high: interval?.high ?? null,
                      low: interval?.low ?? null,
                    }
                  : null,
              ];
            })
          ),
          correctness: load?.correctness ?? null,
          lcpRoles: lcpRoles(load),
          medians: Object.fromEntries(
            LOAD_METRICS.map((key) => [key, median(load, key)])
          ),
          p75: Object.fromEntries(
            LOAD_METRICS.map((key) => [key, load?.metrics[key]?.p75 ?? null])
          ),
        },
        product: fixture.product,
        profile: cell.outcome.profile,
        revision: fixture.revision,
      };
    });
}

/**
 * The summary of every measured cell under `out`. `label` names the
 * comparison family, such as `2026-12-10-matrix`.
 */
export function mergeCells(out: string, label: string) {
  // The family counts every planned comparison, measured or not, so a cell
  // that failed can't narrow the others' intervals.
  const plan = readJson<{
    cells: { comparisons: number; profile: ProfileName }[];
  }>(path.join(out, "plan.json"));
  const byProfile = Map.groupBy(readCells(out), (cell) => cell.outcome.profile);
  return Object.fromEntries(
    [...byProfile].map(([profile, cells]) => {
      const family = {
        comparisons: plan.cells
          .filter((entry) => entry.profile === profile)
          .reduce((count, entry) => count + entry.comparisons, 0),
        id: `${label}-${profile}`,
      };
      const hosts = Object.entries(
        Object.groupBy(
          cells,
          (cell) => cell.envelope.manifest.environment.cpu ?? "unavailable"
        )
      ).map(([cpu, group]) => ({ cells: group?.length ?? 0, cpu }));
      const conditions = {
        collectorSourceHash: shared(
          cells,
          "the collector",
          (cell) => cell.envelope.manifest.environment.collectorSourceHash
        ),
        comparisonFamily: family,
        completedAt: cells
          .map((cell) => cell.outcome.finishedAt)
          .toSorted()
          .at(-1),
        cpuCalibration: shared(
          cells,
          "CPU calibration",
          (cell) => cell.envelope.manifest.profile.cpuCalibration ?? null
        ),
        cpuSlowdown: shared(
          cells,
          "CPU slowdown",
          (cell) => cell.envelope.manifest.profile.cpuSlowdown
        ),
        host: {
          cpus: hosts,
          platform: shared(
            cells,
            "the platform",
            (cell) => cell.envelope.manifest.environment.platform
          ),
          release: shared(
            cells,
            "the kernel",
            (cell) => cell.envelope.manifest.environment.release
          ),
        },
        versions: shared(
          cells,
          "versions",
          (cell) => cell.envelope.manifest.versions
        ),
      };
      return [
        profile,
        { conditions, rows: cells.flatMap((cell) => rows(cell, family)) },
      ];
    })
  );
}
