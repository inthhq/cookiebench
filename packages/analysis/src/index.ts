import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

import {
  ANALYSIS_VERSION,
  bonferroniIntervalLevel,
  COMPARED_LOAD_METRICS,
  decodeResult,
  FAMILY_LEVEL,
  INTERVALS_PER_COMPARISON,
} from "@cookiebench/schema";
import type {
  Comparison,
  ConfidenceInterval,
  CurrentAnalysis,
  FixtureConfig,
  MetricSummary,
  Multiplicity,
  PairedSummary,
  ResultEnvelope,
  Sample,
  ScenarioConfig,
} from "@cookiebench/schema";

import { artifactEligibility } from "./artifacts.ts";
import { lcpComparison } from "./lcp.ts";
import { interpolate, metric, percentile, summarize } from "./summary.ts";
import type { MetricContext } from "./validity.ts";
import { measurementValidity, metricEligibility } from "./validity.ts";

export { ANALYSIS_VERSION } from "@cookiebench/schema";
export { cellStatus, summarizeCells } from "./cell.ts";
export type { CellMetric, CellSummary } from "./cell.ts";
export { summarizeCorrectness } from "./correctness.ts";
export type { CorrectnessSummary } from "./correctness.ts";

export interface ComparisonFamily {
  /** Stable label for the family, such as a matrix run's name and profile. */
  id: string;
  /** Every paired comparison the family declares, regardless of outcome. */
  comparisons: number;
}
export type Analysis = CurrentAnalysis;

/** Fewest eligible pairs that support an interval and an eligible comparison. */
export const MINIMUM_PAIRS = 15;

/** Hashing the comparison identity gives each comparison its own deterministic bootstrap stream. */
function comparisonSeed(seed: number, key: string): number {
  return Number.parseInt(
    createHash("sha256")
      .update(`${seed}\u0000${key}`)
      .digest("hex")
      .slice(0, 8),
    16
  );
}

/** Enough resamples to place about ten draws beyond each adjusted tail. */
function resamplesFor(level: number): number {
  const tail = (1 - level) / 2;
  return Math.max(2000, Math.ceil(10 / tail / 1000) * 1000);
}

function random(seed: number) {
  let state = seed % 4_294_967_296;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

interface MetricContexts {
  baseline: MetricContext;
  candidate: MetricContext;
}

function eligiblePair(
  sample: Sample,
  control: Sample | undefined,
  key: string,
  contexts: MetricContexts
): boolean {
  return (
    control !== undefined &&
    metricEligibility(sample, key, contexts.candidate).length === 0 &&
    metricEligibility(control, key, contexts.baseline).length === 0
  );
}

function conclusion(
  interval: PairedSummary["confidenceInterval"]
): PairedSummary["conclusion"] {
  if (interval && interval.high < 0) {
    return "candidate-lower";
  }
  if (interval && interval.low > 0) {
    return "candidate-higher";
  }
  return "inconclusive";
}

interface PairedValue {
  baseline: number;
  candidate: number;
}

/** Eligible baseline and candidate values with the same pair ID and attempt. */
function pairValues(
  baseline: readonly Sample[],
  candidate: readonly Sample[],
  key: string,
  contexts: MetricContexts
): PairedValue[] {
  const pairs = new Map<string, Sample>();
  for (const sample of baseline) {
    if (!sample.pairId) {
      continue;
    }
    const id = `${sample.scenarioId}:${sample.pairId}:${sample.attempt}`;
    if (pairs.has(id)) {
      throw new Error(`Duplicate baseline pair ${id}`);
    }
    pairs.set(id, sample);
  }
  const seen = new Set<string>();
  const values: PairedValue[] = [];
  for (const sample of candidate) {
    if (!sample.pairId) {
      continue;
    }
    const id = `${sample.scenarioId}:${sample.pairId}:${sample.attempt}`;
    if (seen.has(id)) {
      throw new Error(`Duplicate candidate pair ${id}`);
    }
    seen.add(id);
    const control = pairs.get(id);
    const value = metric(sample, key);
    const reference = control && metric(control, key);
    if (
      eligiblePair(sample, control, key, contexts) &&
      value?.status === "measured" &&
      reference?.status === "measured"
    ) {
      if (value.unit !== reference.unit || value.method !== reference.method) {
        throw new Error(
          "Paired metric units and collection methods must match."
        );
      }
      values.push({ baseline: reference.value, candidate: value.value });
    }
  }
  return values;
}

function sortedQuantile(sorted: Float64Array, probability: number): number {
  const value = interpolate(sorted, (sorted.length - 1) * probability);
  if (value === undefined) {
    throw new Error("Quantile requires a nonempty sample.");
  }
  return value;
}

/** One paired bootstrap: both statistics come from the same resampled pairs. */
function bootstrapIntervals(
  pairs: readonly PairedValue[],
  interval: { level: number; seed: number }
): { median: ConfidenceInterval; p75Delta: ConfidenceInterval } {
  const drawRandom = random(interval.seed);
  const resamples = resamplesFor(interval.level);
  const medians = new Float64Array(resamples);
  const p75Deltas = new Float64Array(resamples);
  const differences = new Float64Array(pairs.length);
  const baselines = new Float64Array(pairs.length);
  const candidates = new Float64Array(pairs.length);
  for (let resample = 0; resample < resamples; resample += 1) {
    for (let index = 0; index < pairs.length; index += 1) {
      const pair = pairs[Math.floor(drawRandom() * pairs.length)];
      if (pair === undefined) {
        throw new Error("Bootstrap index outside nonempty sample.");
      }
      differences[index] = pair.candidate - pair.baseline;
      baselines[index] = pair.baseline;
      candidates[index] = pair.candidate;
    }
    medians[resample] = sortedQuantile(differences.toSorted(), 0.5);
    p75Deltas[resample] =
      sortedQuantile(candidates.toSorted(), 0.75) -
      sortedQuantile(baselines.toSorted(), 0.75);
  }
  const tail = (1 - interval.level) / 2;
  const bounds = (draws: Float64Array): ConfidenceInterval => {
    const sorted = draws.toSorted();
    return {
      high: sortedQuantile(sorted, 1 - tail),
      level: interval.level,
      low: sortedQuantile(sorted, tail),
      method: "paired-percentile-bootstrap",
      resamples,
    };
  };
  return { median: bounds(medians), p75Delta: bounds(p75Deltas) };
}

function summarizePairs(
  pairs: readonly PairedValue[],
  interval?: { level: number; seed: number }
): PairedSummary {
  // Small batches do not support a stable-looking uncertainty interval.
  const intervals =
    interval && pairs.length >= MINIMUM_PAIRS
      ? bootstrapIntervals(pairs, interval)
      : null;
  const differences = pairs.map((pair) => pair.candidate - pair.baseline);
  const candidateP75 = percentile(
    pairs.map((pair) => pair.candidate),
    0.75
  );
  const baselineP75 = percentile(
    pairs.map((pair) => pair.baseline),
    0.75
  );
  return {
    conclusion: conclusion(intervals?.median ?? null),
    confidenceInterval: intervals?.median ?? null,
    count: pairs.length,
    medianDifference: percentile(differences, 0.5),
    p75Delta: {
      confidenceInterval: intervals?.p75Delta ?? null,
      estimate:
        candidateP75 === null || baselineP75 === null
          ? null
          : candidateP75 - baselineP75,
    },
    pairDifferenceP75: percentile(differences, 0.75),
  };
}

// A baseline runs no CMP, so its declared mode only names the page it stands
// in for. When both fixtures come from the same production server, they
// share a build and page, as every arm on a framework matrix does, and a CMP
// in another mode can still pair with it.
function sameServer(baseline: FixtureConfig, candidate: FixtureConfig) {
  return (
    baseline.server !== undefined &&
    isDeepStrictEqual(baseline.server, candidate.server)
  );
}

function compatibleFixture(baseline: FixtureConfig, candidate: FixtureConfig) {
  return (
    baseline.framework === candidate.framework &&
    baseline.frameworkVersion === candidate.frameworkVersion &&
    (baseline.mode === candidate.mode || sameServer(baseline, candidate))
  );
}

/** The scenarios whose candidate and baseline samples pair: fresh-visitor loads. */
export function isPairedLoad(scenario: ScenarioConfig): boolean {
  return scenario.action === "load" && scenario.visitor === "fresh";
}

/**
 * Comparisons a run configuration declares across the published load
 * metrics: each candidate on each paired-load scenario, per metric. A
 * comparison family that publishes several runs together sums these.
 */
export function declaredComparisons(config: {
  readonly fixtures: readonly Pick<FixtureConfig, "baseline">[];
  readonly scenarios: readonly ScenarioConfig[];
}): number {
  const candidates = config.fixtures.filter((fixture) => !fixture.baseline);
  return (
    candidates.length *
    config.scenarios.filter(isPairedLoad).length *
    COMPARED_LOAD_METRICS.length
  );
}

function coverageReasons(
  comparableWindow: boolean,
  cells: readonly (readonly Sample[])[],
  summaries: readonly MetricSummary[],
  pairs: number
): string[] {
  const reasons: string[] = [];
  if (!comparableWindow) {
    reasons.push(
      "Paired baseline comparisons require fresh-visitor load-only scenarios with matching observation windows and blocked optional workloads."
    );
  }
  if (cells.some((cell) => cell.length === 0)) {
    reasons.push("No samples in one or both comparison cells.");
  }
  if (summaries.some((summary) => summary.excluded > 0)) {
    reasons.push("One or more recorded metric values are ineligible.");
  }
  if (summaries.some((summary) => summary.missing > 0)) {
    reasons.push("Required metric measurements are missing.");
  }
  if (summaries.some((summary) => summary.measured !== pairs)) {
    reasons.push(
      "Eligible metric observations do not have complete one-to-one pairing within the same run."
    );
  }
  if (pairs < MINIMUM_PAIRS) {
    reasons.push(
      `Fewer than ${MINIMUM_PAIRS} eligible paired metric observations.`
    );
  }
  return reasons;
}

function adjustIntervals(
  comparisons: readonly Comparison[],
  inferential: readonly {
    index: number;
    pairs: readonly PairedValue[];
    seed: number;
  }[],
  family: ComparisonFamily,
  declarable: number
): { comparisons: Comparison[]; multiplicity: Multiplicity } {
  if (
    !Number.isSafeInteger(family.comparisons) ||
    family.comparisons < declarable
  ) {
    throw new Error(
      `Comparison family ${family.id} declares ${family.comparisons} comparisons, fewer than the ${declarable} in this analysis.`
    );
  }
  const intervals = family.comparisons * INTERVALS_PER_COMPARISON;
  const intervalLevel = bonferroniIntervalLevel(intervals);
  const adjusted = new Map(
    inferential.map(({ index, pairs, seed }) => [
      index,
      summarizePairs(pairs, { level: intervalLevel, seed }),
    ])
  );
  return {
    comparisons: comparisons.map((comparison, index) => {
      const paired = adjusted.get(index);
      return paired ? { ...comparison, paired } : comparison;
    }),
    multiplicity: {
      comparisons: family.comparisons,
      family: family.id,
      familyLevel: FAMILY_LEVEL,
      intervalLevel,
      intervals,
      method: "bonferroni",
    },
  };
}

/**
 * Compares every candidate fixture and scenario in one run with that run's
 * compatible baseline. Pairs share a pair ID within the run, so a comparison
 * never spans two runs.
 *
 * Intervals are Bonferroni-adjusted over a declared family. Without `family`,
 * the family is this invocation's fresh-load comparisons, the only ones whose
 * design permits an interval. Callers that publish several invocations
 * together, such as a matrix merge, declare the combined family instead.
 */
export function compareResults(
  input: ResultEnvelope,
  metricKey: string,
  options: { family?: ComparisonFamily } = {}
): Analysis {
  const result = decodeResult(input);
  const { manifest } = result;
  const comparisons: Comparison[] = [];
  const inferential: { index: number; pairs: PairedValue[]; seed: number }[] =
    [];
  let declarable = 0;
  for (const fixture of result.fixtures.filter((item) => !item.baseline)) {
    const controls = result.fixtures.filter(
      (item) => item.baseline && compatibleFixture(item, fixture)
    );
    const [control] = controls;
    if (controls.length !== 1 || !control) {
      throw new Error(
        `Expected one compatible baseline for fixture ${fixture.id}.`
      );
    }
    for (const scenario of result.scenarios) {
      const baselineSamples = result.samples.filter(
        (sample) =>
          sample.fixtureId === control.id && sample.scenarioId === scenario.id
      );
      const candidateSamples = result.samples.filter(
        (sample) =>
          sample.fixtureId === fixture.id && sample.scenarioId === scenario.id
      );
      const metrics = [...baselineSamples, ...candidateSamples].flatMap(
        (sample) => {
          const measurement = metric(sample, metricKey);
          return measurement ? [measurement] : [];
        }
      );
      const units = new Set(metrics.map((measurement) => measurement.unit));
      const methods = new Set(metrics.map((measurement) => measurement.method));
      if (units.size > 1 || methods.size > 1) {
        throw new Error(`Incompatible metric ${metricKey} units or methods.`);
      }
      const contexts = {
        baseline: { fixture: control, manifest, scenario },
        candidate: { fixture, manifest, scenario },
      };
      const baselineSummary = summarize(
        baselineSamples,
        metricKey,
        contexts.baseline
      );
      const candidateSummary = summarize(
        candidateSamples,
        metricKey,
        contexts.candidate
      );
      const comparableWindow = isPairedLoad(scenario);
      if (comparableWindow) {
        declarable += 1;
      }
      // The current runner coerces baseline actions to load-only. Those windows cannot support action deltas.
      const pairs = pairValues(
        comparableWindow ? baselineSamples : [],
        comparableWindow ? candidateSamples : [],
        metricKey,
        contexts
      );
      const reasons: string[] = [
        ...measurementValidity(manifest, fixture, metricKey, scenario),
        ...measurementValidity(manifest, control, metricKey, scenario),
        ...artifactEligibility(fixture, candidateSamples),
        ...artifactEligibility(control, baselineSamples),
        ...coverageReasons(
          comparableWindow,
          [baselineSamples, candidateSamples],
          [baselineSummary, candidateSummary],
          pairs.length
        ),
      ];
      const eligibilityReasons = [...new Set(reasons)];
      const eligible = eligibilityReasons.length === 0;
      if (eligible) {
        inferential.push({
          index: comparisons.length,
          pairs,
          seed: comparisonSeed(
            manifest.seed,
            [metricKey, scenario.id, control.id, fixture.id].join("\u0000")
          ),
        });
      }
      comparisons.push({
        ...lcpComparison(
          metricKey,
          baselineSamples,
          candidateSamples,
          contexts
        ),
        baseline: baselineSummary,
        baselineFixtureId: control.id,
        candidate: candidateSummary,
        candidateFixtureId: fixture.id,
        deployment: {
          baseline: control.deployment ?? null,
          candidate: fixture.deployment ?? null,
        },
        eligibilityReasons,
        eligible,
        // Descriptive only; adjustIntervals adds the interval and verdict when eligible.
        paired: summarizePairs(pairs),
        scenarioId: scenario.id,
        unit: metrics[0]?.unit ?? null,
      });
    }
  }
  const adjusted = adjustIntervals(
    comparisons,
    inferential,
    options.family ?? { comparisons: declarable, id: "compare-invocation" },
    declarable
  );
  return {
    analysisVersion: ANALYSIS_VERSION,
    comparisons: adjusted.comparisons,
    metricKey,
    multiplicity: adjusted.multiplicity,
    sourceRunIds: [manifest.id],
  };
}
