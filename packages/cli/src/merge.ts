// Merges the cells of a matrix run into one summary.json, with each
// comparison's interval adjusted over every comparison the run makes on that
// profile. Cells may run on different machines; each pairs its arms with the
// baseline it measured, and the summary records every host CPU it saw.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import {
  cellStatus,
  compareResults,
  summarizeCells,
} from "@cookiebench/analysis";
import type { CellSummary } from "@cookiebench/analysis";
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

type Profile = "desktop" | "mobile";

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

const profileOf = (envelope: ResultEnvelope): Profile =>
  envelope.manifest.profile.isMobile ? "mobile" : "desktop";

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
  const baseline = summaries.find(
    (entry) => entry.baseline && entry.scenarioId === "load"
  );
  const analyses = COMPARED_LOAD_METRICS.map(
    (metric) => [metric, compareResults(envelope, metric, { family })] as const
  );
  return envelope.fixtures
    .filter((fixture) => !fixture.baseline)
    .map((fixture) => {
      const own = summaries.filter((entry) => entry.fixtureId === fixture.id);
      const load = own.find((entry) => entry.scenarioId === "load");
      const metric = (entry: CellSummary, key: string) => entry.metrics[key];
      return {
        cell: cell.outcome.id,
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
                (metric(entry, "action.followup-input-to-next-paint")
                  ?.excluded ?? 0) > 0,
              inputToNextPaint: median(entry, "action.input-to-next-paint"),
              inputToNextPaintExcluded:
                (metric(entry, "action.input-to-next-paint")?.excluded ?? 0) >
                0,
              reasons: entry.correctness.reasons,
              status: cellStatus(entry),
            },
          ])
        ),
        framework: fixture.framework,
        host: cell.outcome.host ?? null,
        load: {
          baseline: Object.fromEntries(
            LOAD_METRICS.map((key) => [key, median(baseline, key)])
          ),
          baselineFixture: baseline?.fixtureId ?? null,
          comparisons: Object.fromEntries(
            analyses.map(([key, analysis]) => {
              const found = analysis.comparisons.find(
                (entry) =>
                  entry.scenarioId === "load" &&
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
        profile: profileOf(envelope),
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
    cells: { candidates: number; profile: Profile }[];
  }>(path.join(out, "plan.json"));
  const byProfile = Map.groupBy(readCells(out), (cell) =>
    profileOf(cell.envelope)
  );
  return Object.fromEntries(
    [...byProfile].map(([profile, cells]) => {
      const candidates = plan.cells
        .filter((entry) => entry.profile === profile)
        .reduce((count, entry) => count + entry.candidates, 0);
      const family = {
        comparisons: candidates * COMPARED_LOAD_METRICS.length,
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
