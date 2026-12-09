import { decodeCorrectnessEvidence } from "@cookiebench/schema";
import type {
  FixtureConfig,
  LcpAttributionSummary,
  MetricSummary,
  MetricUnit,
  ResultEnvelope,
  ScenarioConfig,
} from "@cookiebench/schema";
import { Option } from "effect";

import { summarizeCorrectness } from "./correctness.ts";
import type { CorrectnessSummary } from "./correctness.ts";
import { summarizeLcpAttribution } from "./lcp.ts";
import { summarize } from "./summary.ts";
import { measurementValidity } from "./validity.ts";

export interface CellMetric extends MetricSummary {
  unit: MetricUnit | null;
  /** Collector invalidations that apply to this metric, even when no value was recorded. */
  validityWarnings: string[];
}
/** Every attempt of one fixture in one scenario of a run. */
export interface CellSummary {
  attempts: number;
  baseline: boolean;
  correctness: CorrectnessSummary;
  deployment: FixtureConfig["deployment"] | null;
  failed: number;
  failures: { sampleId: string; code: string; message: string }[];
  fixtureId: string;
  /** Attempts that also ran the separate page-action probe after the consent action. */
  followupProbes: number;
  incomplete: number;
  lcpAttribution: LcpAttributionSummary;
  metrics: Record<string, CellMetric>;
  passed: number;
  scenarioId: string;
}

function summarizeCell(
  result: ResultEnvelope,
  fixture: FixtureConfig,
  scenario: ScenarioConfig
): CellSummary {
  const samples = result.samples.filter(
    (sample) =>
      sample.fixtureId === fixture.id && sample.scenarioId === scenario.id
  );
  const context = { fixture, manifest: result.manifest, scenario };
  const keys = [
    ...new Set(
      samples.flatMap((sample) => sample.measurements.map((item) => item.key))
    ),
  ].toSorted();
  return {
    attempts: samples.length,
    baseline: fixture.baseline,
    correctness: summarizeCorrectness(samples),
    deployment: fixture.deployment ?? null,
    failed: samples.filter((sample) => sample.status === "failed").length,
    failures: samples.flatMap((sample) =>
      sample.failures.map((failure) => ({ sampleId: sample.id, ...failure }))
    ),
    fixtureId: fixture.id,
    followupProbes: samples.filter((sample) =>
      Option.exists(
        decodeCorrectnessEvidence(sample.diagnostics),
        (evidence) => evidence.followupProbe !== undefined
      )
    ).length,
    incomplete: samples.filter((sample) => sample.status === "incomplete")
      .length,
    lcpAttribution: summarizeLcpAttribution(samples, context),
    metrics: Object.fromEntries(
      keys.map((key) => [
        key,
        {
          ...summarize(samples, key, context),
          unit:
            samples
              .flatMap((sample) => sample.measurements)
              .find((measurement) => measurement.key === key)?.unit ?? null,
          validityWarnings: measurementValidity(
            result.manifest,
            fixture,
            key,
            scenario
          ),
        },
      ])
    ),
    passed: samples.filter((sample) => sample.status === "passed").length,
    scenarioId: scenario.id,
  };
}

/** One summary per fixture and scenario, in the envelope's fixture then scenario order. */
export function summarizeCells(result: ResultEnvelope): CellSummary[] {
  return result.fixtures.flatMap((fixture) =>
    result.scenarios.map((scenario) => summarizeCell(result, fixture, scenario))
  );
}

/**
 * A cell is verified only when every attempt established its consent
 * correctness, failed when any attempt broke an assertion, and unknown
 * otherwise, including a cell with no attempts.
 */
export function cellStatus(
  cell: Pick<CellSummary, "correctness">
): "verified" | "failed" | "unknown" {
  const { attempts, failed, verified } = cell.correctness;
  if (attempts > 0 && verified === attempts) {
    return "verified";
  }
  return failed > 0 ? "failed" : "unknown";
}
