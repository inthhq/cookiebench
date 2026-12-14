import type {
  CensoredStatistic,
  MetricSummary,
  Sample,
} from "@cookiebench/schema";

import type { MetricContext } from "./validity.ts";
import {
  censoringWindow,
  isRightCensored,
  metricEligibility,
} from "./validity.ts";

/**
 * R-7 interpolation at a zero-based `position` in ascending values, the
 * default quantile in R and NumPy. Undefined when the position falls outside.
 */
export function interpolate(
  sorted: ArrayLike<number>,
  position: number
): number | undefined {
  const lower = sorted[Math.floor(position)];
  const upper = sorted[Math.ceil(position)];
  if (lower === undefined || upper === undefined) {
    return undefined;
  }
  return lower + (upper - lower) * (position - Math.floor(position));
}

export function percentile(
  values: readonly number[],
  probability: number
): number | null {
  if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
    throw new RangeError("Probability must be between zero and one.");
  }
  if (values.some((value) => !Number.isFinite(value))) {
    throw new RangeError("Percentiles require finite values.");
  }
  if (values.length === 0) {
    return null;
  }
  const sorted = values.toSorted((a, b) => a - b);
  return interpolate(sorted, (sorted.length - 1) * probability) ?? null;
}

/** R-7 percentile over exact values plus censored values that exceed all of them. */
function censoredPercentile(
  values: readonly number[],
  censored: number,
  probability: number
): number | "exceeds-window" | null {
  if (censored === 0) {
    return percentile(values, probability);
  }
  const position = (values.length + censored - 1) * probability;
  if (Math.ceil(position) >= values.length) {
    return "exceeds-window";
  }
  return (
    interpolate(
      values.toSorted((a, b) => a - b),
      position
    ) ?? null
  );
}

export function metric(sample: Sample, key: string) {
  return sample.measurements.find((measurement) => measurement.key === key);
}

/**
 * Summarizes eligible values. Action completion endpoints verified only after
 * the observation window are right-censored: they count toward percentiles as
 * values beyond the window, and a statistic that depends on them is null and
 * listed in `censoring.exceedsWindow`.
 */
export function summarize(
  samples: readonly Sample[],
  key: string,
  context: MetricContext
): MetricSummary {
  const eligible = samples.filter(
    (sample) => metricEligibility(sample, key, context).length === 0
  );
  const available = samples.filter(
    (sample) => metric(sample, key)?.status === "measured"
  ).length;
  const values = eligible.flatMap((sample) => {
    const measurement = metric(sample, key);
    return measurement?.status === "measured" ? [measurement.value] : [];
  });
  const window = censoringWindow(key, context);
  const censoredSamples = samples.filter((sample) =>
    isRightCensored(sample, key, context)
  );
  const censored = censoredSamples.length;
  const exceedsWindow: CensoredStatistic[] =
    censored > 0 ? ["mean", "max"] : [];
  const statistic = (name: "median" | "p75", probability: number) => {
    const value = censoredPercentile(values, censored, probability);
    if (value === "exceeds-window") {
      exceedsWindow.push(name);
      return null;
    }
    return value;
  };
  const median = statistic("median", 0.5);
  const p75 = statistic("p75", 0.75);
  return {
    attempts: samples.length,
    available,
    censoring:
      window === undefined
        ? null
        : {
            censored,
            exceedsWindow: exceedsWindow.toSorted(),
            windowMs: window,
          },
    eligibilityReasons: [
      ...new Set(
        samples
          .filter((sample) => !censoredSamples.includes(sample))
          .flatMap((sample) => metricEligibility(sample, key, context))
      ),
    ],
    excluded:
      available -
      values.length -
      censoredSamples.filter(
        (sample) => metric(sample, key)?.status === "measured"
      ).length,
    failed: samples.filter((sample) => sample.status === "failed").length,
    includedIncomplete: eligible.filter(
      (sample) => sample.status === "incomplete"
    ).length,
    incomplete: samples.filter((sample) => sample.status === "incomplete")
      .length,
    max: values.length && censored === 0 ? Math.max(...values) : null,
    mean:
      values.length && censored === 0
        ? values.reduce((sum, value) => sum + value / values.length, 0)
        : null,
    measured: values.length,
    median,
    min: values.length ? Math.min(...values) : null,
    missing: samples.filter(
      (sample) => metric(sample, key)?.status !== "measured"
    ).length,
    p75,
    passed: samples.filter((sample) => sample.status === "passed").length,
  };
}
