import { decodeAnalysis } from "@cookiebench/schema";
import type {
  FixtureConfig,
  Measurement,
  ResultEnvelope,
  Sample,
  ScenarioConfig,
} from "@cookiebench/schema";
import { describe, expect, it } from "vitest";

import { compareResults } from "./index.ts";
import { percentile, summarize } from "./summary.ts";

const runId = "11111111-1111-4111-8111-111111111111";
const fixtureCodes: Record<string, number> = {
  baseline: 0,
  vendor: 1,
  "vendor-a": 2,
  "vendor-b": 3,
};
const requests = (value: number): Measurement[] => [
  {
    key: "initial.requests",
    method: "passive-v1",
    status: "measured",
    unit: "count",
    value,
  },
];
const lcp = (value: number): Measurement[] => [
  {
    key: "page.lcp",
    method: "native-lcp",
    status: "measured",
    unit: "ms",
    value,
  },
];
const sample = (
  fixtureId: string,
  index: number,
  measurements: Measurement[] = requests(1),
  overrides: Partial<Sample> = {}
): Sample => ({
  attempt: 0,
  failures: [],
  fixtureId,
  id: `22222222-2222-4222-8222-${fixtureCodes[fixtureId]}${String(index).padStart(11, "0")}`,
  iteration: index,
  measurements,
  pairId: `pair-${index}`,
  runId,
  scenarioId: "load",
  status: "passed",
  ...overrides,
});
const series = (
  fixtureId: string,
  values: readonly number[],
  measurements: (value: number) => Measurement[] = requests
) =>
  values.map((value, index) => sample(fixtureId, index, measurements(value)));
const repeat = (count: number, value: number) =>
  Array.from({ length: count }, () => value);

const fixture = (id: string, baseline = false): FixtureConfig => ({
  adapter: {
    accept: "#accept",
    banner: "#banner",
    reject: "#reject",
    stateGlobal: "state",
  },
  baseline,
  configurationHash: "config",
  framework: "react",
  frameworkVersion: "19",
  id,
  mode: "hosted",
  product: id,
  revision: "1",
  schemaVersion: 3,
  url: "http://localhost:3000",
  version: "1",
});
const scenario: ScenarioConfig = {
  action: "load",
  actionDeadlineMs: 1000,
  cache: "cold",
  expectedBanner: true,
  followupOffsetMs: 100,
  id: "load",
  input: "pointer",
  navigationTimeoutMs: 1000,
  observationMs: 2000,
  readiness: "ready",
  visitor: "fresh",
  workload: { categories: ["analytics"], scriptCount: 1 },
};
const manifest: ResultEnvelope["manifest"] = {
  collectorVersion: "v3",
  createdAt: "2026-09-27T12:00:00Z",
  environment: { os: "linux" },
  id: runId,
  methodologyVersion: "v3",
  profile: {
    cpuSlowdown: 1,
    deviceScaleFactor: 1,
    id: "desktop",
    isMobile: false,
    locale: "en-US",
    network: {
      downloadBytesPerSecond: 100_000,
      latencyMs: 0,
      uploadBytesPerSecond: 100_000,
    },
    region: "US",
    viewport: { height: 720, width: 1280 },
  },
  seed: 42,
  versions: { browser: "140.0" },
};
/** One run holding the baseline and the CMP fixtures with the given samples. */
const run = (
  samples: readonly Sample[],
  overrides: Partial<ResultEnvelope> = {}
): ResultEnvelope => ({
  artifacts: [],
  capabilities: [],
  fixtures: [fixture("baseline", true), fixture("vendor")],
  manifest,
  samples: [...samples],
  scenarios: [scenario],
  schemaVersion: 3,
  status: "incomplete",
  ...overrides,
});
/** 30 pairs: the baseline records one request and the CMP two. */
const standard = () =>
  run([
    ...series("baseline", repeat(30, 1)),
    ...series("vendor", repeat(30, 2)),
  ]);
const withFixtures = (
  input: ResultEnvelope,
  change: (item: FixtureConfig) => FixtureConfig
): ResultEnvelope => ({ ...input, fixtures: input.fixtures.map(change) });
const withSamples = (
  input: ResultEnvelope,
  fixtureId: string,
  change: (item: Sample, index: number) => Sample
): ResultEnvelope => {
  let index = -1;
  return {
    ...input,
    samples: input.samples.map((item) => {
      if (item.fixtureId !== fixtureId) {
        return item;
      }
      index += 1;
      return change(item, index);
    }),
  };
};
const context = {
  fixture: fixture("baseline", true),
  manifest,
  scenario,
};

describe("deterministic aggregation", () => {
  it("retains fractional means without creating fabricated resource arrays", () => {
    expect(
      summarize(
        [
          sample("baseline", 0, requests(1)),
          sample("baseline", 1, requests(2)),
        ],
        "initial.requests",
        context
      )
    ).toMatchObject({ mean: 1.5, median: 1.5, p75: 1.75 });
  });
  it("preserves missing and failed counts without turning missing into zero", () => {
    const failed = sample("baseline", 1, [], {
      failures: [{ code: "banner-missing", message: "Expected banner absent" }],
      status: "failed",
    });
    expect(
      summarize(
        [sample("baseline", 0, requests(2)), failed],
        "initial.requests",
        context
      )
    ).toMatchObject({
      attempts: 2,
      failed: 1,
      mean: 2,
      measured: 1,
      missing: 1,
    });
    expect(summarize([failed], "initial.requests", context)).toMatchObject({
      mean: null,
      median: null,
      p75: null,
    });
  });
  it("uses R-7 percentiles and rejects nonfinite data", () => {
    expect(percentile([4, 1, 3, 2], 0.75)).toBe(3.25);
    expect(percentile([], 0.75)).toBeNull();
    expect(() => percentile([Number.NaN], 0.75)).toThrow(/finite/u);
  });
  it("keeps signed paired differences and withholds small-sample intervals", () => {
    const [comparison] = compareResults(
      run([
        sample("baseline", 0, requests(3)),
        sample("vendor", 0, requests(1)),
      ]),
      "initial.requests"
    ).comparisons;
    expect(comparison?.paired).toMatchObject({
      conclusion: "inconclusive",
      confidenceInterval: null,
      count: 1,
      medianDifference: -2,
    });
    const unmatched = run([
      sample("baseline", 0, requests(3)),
      sample("vendor", 0, requests(1), { pairId: "different" }),
    ]);
    expect(
      compareResults(unmatched, "initial.requests").comparisons[0]?.paired.count
    ).toBe(0);
  });
  it("reports the change in p75 separately from the p75 of pair differences", () => {
    const analysis = compareResults(
      run([
        ...series("baseline", [100, 200, 100, 100], lcp),
        ...series("vendor", [200, 100, 100, 100], lcp),
      ]),
      "page.lcp"
    );
    // Both arms have p75 125 ms, but the within-pair differences have p75 25 ms.
    expect(analysis.comparisons[0]?.paired).toMatchObject({
      p75Delta: { confidenceInterval: null, estimate: 0 },
      pairDifferenceP75: 25,
    });
    expect(decodeAnalysis(analysis)).toEqual(analysis);
  });
  it("compares valid pairs deterministically and never grades the baseline", () => {
    const result = compareResults(standard(), "initial.requests");
    expect(compareResults(standard(), "initial.requests")).toEqual(result);
    expect(
      result.comparisons.map((comparison) => comparison.candidateFixtureId)
    ).toEqual(["vendor"]);
    expect(result.comparisons[0]).toMatchObject({
      eligible: true,
      paired: {
        conclusion: "candidate-higher",
        confidenceInterval: { high: 1, low: 1 },
        count: 30,
        medianDifference: 1,
        p75Delta: { confidenceInterval: { high: 1, low: 1 }, estimate: 1 },
      },
    });
    expect(result.sourceRunIds).toEqual([runId]);
    expect(decodeAnalysis(result)).toEqual(result);
  });
  it("withholds missing measured remote identity while retaining paired observations", () => {
    const result = compareResults(
      withFixtures(standard(), (item) =>
        item.baseline ? item : { ...item, artifactPolicy: "mutable-network" }
      ),
      "initial.requests"
    );
    expect(result.comparisons[0]).toMatchObject({
      eligible: false,
      paired: { count: 30, medianDifference: 1 },
    });
    expect(result.comparisons[0]?.eligibilityReasons.join(",")).toContain(
      "identity is missing"
    );
  });
  it("pairs a CMP in another mode only with a baseline from its own server", () => {
    const server = {
      cwd: "fixture",
      readinessTimeoutMs: 1000,
      readinessUrl: "http://localhost:3000/health",
      start: { args: ["start"], command: "pnpm" },
    };
    const served = (candidate: Partial<FixtureConfig>) =>
      withFixtures(standard(), (item) =>
        item.baseline
          ? { ...item, server }
          : { ...item, mode: "manifest", server, ...candidate }
      );
    expect(
      compareResults(served({}), "initial.requests").comparisons
    ).toHaveLength(1);
    expect(() =>
      compareResults(
        served({ server: { ...server, cwd: "other" } }),
        "initial.requests"
      )
    ).toThrow(/compatible baseline/u);
    expect(() =>
      compareResults(
        withFixtures(standard(), (item) =>
          item.baseline ? item : { ...item, mode: "manifest" }
        ),
        "initial.requests"
      )
    ).toThrow(/compatible baseline/u);
  });
  it("rejects other framework versions and mixed collection methods", () => {
    expect(() =>
      compareResults(
        withFixtures(standard(), (item) =>
          item.baseline ? item : { ...item, frameworkVersion: "20" }
        ),
        "initial.requests"
      )
    ).toThrow(/compatible baseline/u);
    expect(() =>
      compareResults(
        withSamples(standard(), "vendor", (item) => ({
          ...item,
          measurements: item.measurements.map((measurement) => ({
            ...measurement,
            method: "different",
          })),
        })),
        "initial.requests"
      )
    ).toThrow(/methods/u);
  });
});

const delta = (index: number) => ((index * 37) % 30) - 10 + index * 0.13;

describe("family-wise interval control", () => {
  it("records the declared family and widens intervals to its Bonferroni level", () => {
    // Seven of 30 pairs go the other way: clear for one comparison, not across 90.
    const shifted = withSamples(standard(), "vendor", (item, index) => ({
      ...item,
      measurements: requests(index < 7 ? 0 : 2),
    }));
    const single = compareResults(shifted, "initial.requests");
    expect(single.multiplicity).toEqual({
      comparisons: 1,
      family: "compare-invocation",
      familyLevel: 0.95,
      intervalLevel: 0.975,
      intervals: 2,
      method: "bonferroni",
    });
    expect(single.comparisons[0]?.paired.conclusion).toBe("candidate-higher");
    const family = compareResults(shifted, "initial.requests", {
      family: { comparisons: 90, id: "batch:test" },
    });
    expect(family.multiplicity).toMatchObject({
      comparisons: 90,
      family: "batch:test",
      intervalLevel: 0.9997222222222222,
      intervals: 180,
    });
    expect(family.comparisons[0]?.paired).toMatchObject({
      conclusion: "inconclusive",
      confidenceInterval: { level: 0.9997222222222222 },
      p75Delta: { confidenceInterval: { level: 0.9997222222222222 } },
    });
    expect(decodeAnalysis(family)).toEqual(family);
    expect(() =>
      compareResults(shifted, "initial.requests", {
        family: { comparisons: 0, id: "too-small" },
      })
    ).toThrow(/fewer than the 1/u);
  });
  it("draws a separate deterministic bootstrap stream for each comparison", () => {
    const input = run(
      [
        ...series("baseline", repeat(30, 500), lcp),
        ...["vendor-a", "vendor-b"].flatMap((id) =>
          series(
            id,
            repeat(30, 0).map((_, index) => 500 + delta(index)),
            lcp
          )
        ),
      ],
      {
        fixtures: [
          fixture("baseline", true),
          fixture("vendor-a"),
          fixture("vendor-b"),
        ],
      }
    );
    const analysis = compareResults(input, "page.lcp");
    const [first, second] = analysis.comparisons.map(
      (comparison) => comparison.paired
    );
    expect(analysis.multiplicity.comparisons).toBe(2);
    expect(first?.medianDifference).toBe(second?.medianDifference);
    expect(first?.confidenceInterval).not.toBeNull();
    expect(first?.confidenceInterval).not.toEqual(second?.confidenceInterval);
    expect(compareResults(input, "page.lcp")).toEqual(analysis);
  });
});

describe("paired comparison boundaries", () => {
  it("needs 15 pairs for an interval and an eligible comparison", () => {
    const pairs = (count: number) =>
      run([
        ...series("baseline", repeat(count, 1)),
        ...series("vendor", repeat(count, 2)),
      ]);
    const [fifteen] = compareResults(pairs(15), "initial.requests").comparisons;
    expect(fifteen).toMatchObject({
      eligible: true,
      paired: {
        conclusion: "candidate-higher",
        confidenceInterval: { high: 1, low: 1 },
        count: 15,
      },
    });
    const [fourteen] = compareResults(
      pairs(14),
      "initial.requests"
    ).comparisons;
    expect(fourteen).toMatchObject({
      eligible: false,
      paired: { confidenceInterval: null, count: 14, medianDifference: 1 },
    });
    expect(fourteen?.eligibilityReasons).toEqual([
      "Fewer than 15 eligible paired metric observations.",
    ]);
  });
  it("requires complete successful one-to-one coverage, even with 30 surviving pairs", () => {
    const extra = standard();
    const [comparison] = compareResults(
      { ...extra, samples: [...extra.samples, sample("baseline", 30)] },
      "initial.requests"
    ).comparisons;
    expect(comparison).toMatchObject({
      eligible: false,
      paired: {
        conclusion: "inconclusive",
        confidenceInterval: null,
        count: 30,
        medianDifference: 1,
      },
    });
    expect(comparison?.eligibilityReasons.join(" ")).toContain(
      "one-to-one pairing"
    );
    const failed = withSamples(standard(), "baseline", (item, index) =>
      index === 0
        ? {
            ...item,
            failures: [
              { code: "page-unresponsive", message: "Control did not respond" },
            ],
            status: "failed",
          }
        : item
    );
    expect(
      compareResults(failed, "initial.requests").comparisons[0]
    ).toMatchObject({ eligible: false, paired: { count: 29 } });
  });
  it("withholds the interval and verdict when failed candidate visits leave 34 surviving pairs", () => {
    const input = run([
      ...series("baseline", repeat(40, 2)),
      // The six slowest CMP visits fail before recording the metric.
      ...series("vendor", repeat(40, 1)).map((item, index) =>
        index >= 34
          ? {
              ...item,
              failures: [{ code: "page-unresponsive", message: "No LCP" }],
              measurements: [],
              status: "failed" as const,
            }
          : item
      ),
    ]);
    const analysis = compareResults(input, "initial.requests");
    expect(analysis.comparisons[0]).toMatchObject({
      baseline: { measured: 40 },
      candidate: { measured: 34 },
      eligible: false,
      paired: {
        conclusion: "inconclusive",
        confidenceInterval: null,
        count: 34,
        medianDifference: -1,
      },
    });
    expect(decodeAnalysis(analysis)).toEqual(analysis);
  });
  it("rejects duplicate attempt pairs rather than reusing a control", () => {
    const duplicate = (fixtureId: string) =>
      run([
        sample("baseline", 0),
        sample("vendor", 0),
        sample(fixtureId, 1, requests(1), { pairId: "pair-0" }),
      ]);
    expect(() =>
      compareResults(duplicate("baseline"), "initial.requests")
    ).toThrow(/Duplicate baseline/u);
    expect(() =>
      compareResults(duplicate("vendor"), "initial.requests")
    ).toThrow(/Duplicate candidate/u);
  });
  it("withholds action deltas when the baseline ran a load-only window", () => {
    const [comparison] = compareResults(
      { ...standard(), scenarios: [{ ...scenario, action: "accept" }] },
      "initial.requests"
    ).comparisons;
    expect(comparison).toMatchObject({
      eligible: false,
      paired: { confidenceInterval: null, count: 0, medianDifference: null },
    });
    expect(comparison?.eligibilityReasons.join(" ")).toContain("load-only");
  });
  it("withholds returning-visitor deltas against a baseline without an equivalent released workload", () => {
    const [comparison] = compareResults(
      {
        ...standard(),
        scenarios: [
          { ...scenario, expectedBanner: false, visitor: "returning-accepted" },
        ],
      },
      "initial.requests"
    ).comparisons;
    expect(comparison).toMatchObject({
      eligible: false,
      paired: { count: 0, medianDifference: null },
    });
    expect(comparison?.eligibilityReasons.join(" ")).toContain("fresh-visitor");
  });
});

const encoded = (value: number): Measurement[] => [
  {
    key: "initial.encoded-body",
    method: "passive-v1",
    status: "measured",
    unit: "bytes",
    value,
  },
];
it.each([
  "2f50f05bdbdd9eeedd7b341f4e613d0409307e2f9823a80bcfc0a8a9ecb0011e",
  "7594c4d8eaad24aa17351adec7b62ac64f7a2ce902904b34d3e0c2cde010fb84",
])("never requalifies invalidated encoded body evidence from %s", (hash) => {
  const input = run(
    [
      ...series("baseline", repeat(30, 1), encoded),
      ...series("vendor", repeat(30, 2), encoded),
    ],
    {
      manifest: { ...manifest, environment: { collectorSourceHash: hash } },
    }
  );
  const unchanged = JSON.stringify(input);
  const [comparison] = compareResults(
    input,
    "initial.encoded-body"
  ).comparisons;
  expect(comparison).toMatchObject({
    baseline: { available: 30, excluded: 30, measured: 0 },
    eligible: false,
    paired: { count: 0, medianDifference: null },
  });
  expect(comparison?.eligibilityReasons.join(" ")).toContain("invalidated");
  expect(JSON.stringify(input)).toBe(unchanged);
});

it("LCP comparisons retain absolute medians and distinguish the recorded elements", () => {
  const attributed = (fixtureId: string, element: string, value: number) =>
    series(fixtureId, repeat(30, value), lcp).map((item) => ({
      ...item,
      diagnostics: {
        observations: {
          vitals: {
            LCP: {
              entries: [{ element: { id: element, tag: "DIV" }, url: "" }],
            },
          },
        },
      },
    }));
  const [comparison] = compareResults(
    run([
      ...attributed("baseline", "article", 24),
      ...attributed("vendor", "banner", 600),
    ]),
    "page.lcp"
  ).comparisons;
  expect(comparison).toMatchObject({
    baseline: { median: 24 },
    candidate: { median: 600 },
    lcpAttribution: {
      baseline: { elements: [{ id: "article", samples: 30 }], missing: 0 },
      candidate: { elements: [{ id: "banner", samples: 30 }], missing: 0 },
    },
    paired: { medianDifference: 576 },
  });
});

/** LCP is measured; the network total is unavailable, which leaves each visit incomplete. */
const paintRun = () => {
  const paint = (fixtureId: string, value: number) =>
    series(fixtureId, repeat(30, value), (lcpValue) => [
      ...lcp(lcpValue),
      {
        key: "initial.transfer",
        method: "cdp",
        reason: "Network coverage incomplete",
        status: "unavailable",
        unit: "bytes",
      },
    ]).map((item) => ({
      ...item,
      failures: [
        {
          code: "required-measurement-unavailable",
          message: "Required observations unavailable: initial.transfer",
        },
      ],
      status: "incomplete" as const,
    }));
  return run([...paint("baseline", 20), ...paint("vendor", 60)]);
};

it("retains native paint summaries and full pairing when only network totals are unavailable", () => {
  const input = paintRun();
  const retained = JSON.stringify(input);
  const [comparison] = compareResults(input, "page.lcp").comparisons;
  expect(comparison).toMatchObject({
    baseline: {
      attempts: 30,
      available: 30,
      eligibilityReasons: [],
      excluded: 0,
      includedIncomplete: 30,
      incomplete: 30,
      measured: 30,
      median: 20,
      missing: 0,
    },
    candidate: { measured: 30, median: 60 },
    eligible: true,
    lcpAttribution: { baseline: { missing: 30 }, candidate: { missing: 30 } },
    paired: { count: 30, medianDifference: 40 },
  });
  expect(JSON.stringify(input)).toBe(retained);
  expect(
    compareResults(input, "initial.transfer").comparisons[0]
  ).toMatchObject({
    candidate: { measured: 0, median: null, missing: 30 },
    eligible: false,
    paired: { count: 0 },
  });
});

it("does not admit missing paint, true consent failures, unknown incompleteness or unmatched metric pairs", () => {
  const input = withSamples(paintRun(), "vendor", (item, index) => {
    if (index === 0) {
      return { ...item, measurements: [] };
    }
    if (index === 1) {
      return {
        ...item,
        failures: [
          ...item.failures,
          {
            code: "incorrect-permissions",
            message: "Analytics incorrectly permitted",
          },
        ],
      };
    }
    if (index === 2) {
      return { ...item, failures: [] };
    }
    if (index === 3) {
      return { ...item, pairId: "unmatched" };
    }
    return item;
  });
  expect(compareResults(input, "page.lcp").comparisons[0]).toMatchObject({
    candidate: {
      attempts: 30,
      available: 29,
      excluded: 2,
      measured: 27,
      missing: 1,
    },
    eligible: false,
    paired: { count: 26 },
  });
});

it("allows independently measured click timing with measurement-only followup gaps but rejects followup consent failures", () => {
  const click = sample(
    "vendor",
    0,
    [
      {
        key: "action.input-to-next-paint",
        method: "event-timing",
        status: "measured",
        unit: "ms",
        value: 32,
      },
    ],
    {
      failures: [
        {
          code: "followup:required-measurement-unavailable",
          message: "Required observations unavailable: initial.transfer",
        },
      ],
      status: "incomplete",
    }
  );
  const invalid: Sample = {
    ...click,
    failures: [
      ...click.failures,
      { code: "followup:choice-lost-on-reload", message: "Choice lost" },
    ],
  };
  expect(
    summarize([click, invalid], "action.input-to-next-paint", context)
  ).toMatchObject({
    attempts: 2,
    available: 2,
    excluded: 1,
    incomplete: 2,
    measured: 1,
    median: 32,
  });
});

it("excludes invalid historical native timings even when only unrelated measurement gaps made the sample incomplete", () => {
  const [comparison] = compareResults(
    {
      ...paintRun(),
      manifest: { ...manifest, collectorVersion: "cookiebench-runner-3.0.0" },
    },
    "page.lcp"
  ).comparisons;
  expect(comparison).toMatchObject({
    baseline: { available: 30, excluded: 30, measured: 0, median: null },
    candidate: { measured: 0 },
    eligible: false,
    paired: { count: 0, medianDifference: null },
  });
  expect(comparison?.candidate.eligibilityReasons.join(" ")).toContain(
    "invalidated"
  );
});

it("records deployment topology without rejecting expected no-CMP baseline differences", () => {
  const deployed = withFixtures(standard(), (item) => ({
    ...item,
    deployment: item.baseline
      ? { assets: "local", backend: "none" }
      : { assets: "mixed", backend: "remote-service" },
  }));
  expect(
    compareResults(deployed, "initial.requests").comparisons[0]
  ).toMatchObject({
    deployment: {
      baseline: { assets: "local", backend: "none" },
      candidate: { assets: "mixed", backend: "remote-service" },
    },
    eligible: true,
  });
  expect(
    compareResults(standard(), "initial.requests").comparisons[0]
  ).toMatchObject({
    deployment: { baseline: null, candidate: null },
    eligible: true,
  });
});

it("keeps native paint values descriptive when remote artifact coverage cannot qualify unseen assets", () => {
  const input = withSamples(
    withFixtures(paintRun(), (item) =>
      item.baseline ? item : { ...item, artifactPolicy: "mutable-network" }
    ),
    "vendor",
    (item) => ({
      ...item,
      diagnostics: {
        networkCoverage: {
          complete: false,
          reasons: ["Unobserved worker target"],
          scope: "page-target",
        },
        requests: [
          {
            decodedBodySha256: "a".repeat(64),
            finished: true,
            party: "third-party",
            resourceType: "Script",
            url: "https://vendor.test/loader.js",
          },
        ],
      },
    })
  );
  const [comparison] = compareResults(input, "page.lcp").comparisons;
  expect(comparison).toMatchObject({
    candidate: { available: 30, excluded: 0, measured: 30, median: 60 },
    eligible: false,
    paired: { count: 30, medianDifference: 40 },
  });
  expect(comparison?.eligibilityReasons.join(" ")).toContain(
    "network coverage is missing or incomplete"
  );
});

describe("action timings right-censored at the observation window", () => {
  const accept = {
    ...context,
    scenario: { ...scenario, action: "accept" as const, observationMs: 1500 },
  };
  const visit = (
    index: number,
    dismissed: number | undefined,
    failures: Sample["failures"] = []
  ): Sample =>
    sample(
      "vendor",
      index,
      [
        dismissed === undefined
          ? {
              key: "action.dismissed",
              method: "dom",
              reason: "No qualifying observation before the declared deadline",
              status: "unavailable",
              unit: "ms",
            }
          : {
              key: "action.dismissed",
              method: "dom",
              status: "measured",
              unit: "ms",
              value: dismissed,
            },
      ],
      { failures, status: failures.length ? "incomplete" : "passed" }
    );
  const late = [
    {
      code: "observation-window-exceeded",
      message:
        "Action completion was verified only after the measurement cutoff",
    },
  ];
  it("keeps late completions in the percentiles instead of dropping them", () => {
    // One visit in four completes after the 1500 ms window.
    const summary = summarize(
      [visit(0, 100), visit(1, 200), visit(2, 300), visit(3, undefined, late)],
      "action.dismissed",
      accept
    );
    expect(summary).toMatchObject({
      censoring: {
        censored: 1,
        exceedsWindow: ["max", "mean", "p75"],
        windowMs: 1500,
      },
      eligibilityReasons: [],
      max: null,
      mean: null,
      measured: 3,
      median: 250,
      min: 100,
      p75: null,
    });
  });
  it("keeps an in-window endpoint exact and does not censor failed or invalid visits", () => {
    const summary = summarize(
      [
        // Dismissed in time; consent became effective only after the window.
        visit(0, 400, late),
        visit(1, undefined, [
          ...late,
          { code: "incorrect-permissions", message: "Analytics permitted" },
        ]),
        {
          ...visit(2, undefined, [
            { code: "first-input-failed", message: "No completion" },
          ]),
          status: "failed",
        },
      ],
      "action.dismissed",
      accept
    );
    expect(summary).toMatchObject({
      censoring: { censored: 0, exceedsWindow: [] },
      failed: 1,
      max: 400,
      measured: 1,
      median: 400,
    });
    expect(
      summarize([visit(0, 100)], "action.dismissed", context).censoring
    ).toBeNull();
  });
});
