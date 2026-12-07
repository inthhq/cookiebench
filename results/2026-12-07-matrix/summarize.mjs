/**
 * Reads the recorded London (lhr1) six-framework sandbox reports and prints one
 * row per CMP, framework and profile in the CookieBench summary format. Starts
 * no browsers.
 *
 *   node results/2026-12-07-matrix/summarize.mjs > results/2026-12-07-matrix/summary.json
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.dirname(new URL(import.meta.url).pathname);
const read = (file) => JSON.parse(readFileSync(file, "utf-8"));
const median = (metric) => metric?.median ?? null;
const p75 = (metric) => metric?.p75 ?? null;
const excluded = (metric) => (metric?.excluded ?? 0) > 0;

const frameworks = [
  "script",
  "react",
  "nextjs",
  "nuxt",
  "astro",
  "tanstack-start",
];

const cmps = [
  "inth",
  "cookie-control",
  "didomi",
  "enzuzo",
  "iubenda",
  "ketch",
  "onetrust",
  "osano",
  "usercentrics",
  "cookie-yes",
];

const loadKeys = [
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
];

const compared = [
  "page.lcp",
  "initial.transfer",
  "page.primary-content-paint",
  "page.cls",
  "initial.decoded-body",
];

function lcpRoles(attribution) {
  const roles = {
    banner: 0,
    content: 0,
    missing: attribution?.missing ?? 0,
    other: 0,
  };
  for (const element of attribution?.elements ?? []) {
    const role =
      element.role === "banner" || element.role === "content"
        ? element.role
        : "other";
    roles[role] += element.samples;
  }
  return roles;
}

function flowStatus({ attempts, failed, verified }) {
  if (verified === attempts) {
    return "verified";
  }
  return failed > 0 ? "failed" : "unknown";
}

function readComparison(dir, metric, fixtureId) {
  const file = path.join(dir, `compare-${metric}.json`);
  if (!existsSync(file)) {
    return null;
  }
  const found = read(file).comparisons?.find(
    (entry) =>
      entry.scenarioId === "load" && entry.candidateFixtureId === fixtureId
  );
  if (!found) {
    return null;
  }
  const interval = found.eligible ? found.paired?.confidenceInterval : null;
  return {
    conclusion: found.paired?.conclusion ?? null,
    delta: found.paired?.medianDifference ?? null,
    eligibilityReasons: found.eligibilityReasons,
    eligible: found.eligible,
    high: interval?.high ?? null,
    low: interval?.low ?? null,
  };
}

const conditionsByProfile = {
  desktop: {
    collectorSourceHash:
      "f359851e4f7b15d549e882d641cd3205f71af1a18aebd8f02f4fc5b2eb21eb1d",
    comparisonFamily: {
      comparisons: 300,
      id: "sandbox-lhr1:2026-12-07-matrix-desktop",
    },
    completedAt: "2026-12-07T19:57:00.000Z",
    cpuCalibration: null,
    cpuSlowdown: 1,
    host: {
      cpu: "Intel(R) Xeon(R) Processor @ 2.90GHz (Vercel Sandbox, 4 vCPU, lhr1 London)",
      platform: "linux",
      release: "6.18.56",
    },
    versions: {
      browser: "153.0.8010.12",
      effect: "4.0.0-rc.117",
      node: "v24.23.0",
      playwright: "1.63.0",
      "web-vitals": "6.2.2",
    },
  },
  mobile: {
    collectorSourceHash:
      "f359851e4f7b15d549e882d641cd3205f71af1a18aebd8f02f4fc5b2eb21eb1d",
    comparisonFamily: {
      comparisons: 300,
      id: "sandbox-lhr1:2026-12-07-matrix-mobile",
    },
    completedAt: "2026-12-07T19:57:00.000Z",
    cpuCalibration: null,
    cpuSlowdown: 4,
    host: {
      cpu: "Intel(R) Xeon(R) Processor @ 2.90GHz (Vercel Sandbox, 4 vCPU, lhr1 London)",
      platform: "linux",
      release: "6.18.56",
    },
    versions: {
      browser: "153.0.8010.12",
      effect: "4.0.0-rc.117",
      node: "v24.23.0",
      playwright: "1.63.0",
      "web-vitals": "6.2.2",
    },
  },
};

function profileRows(profile) {
  const rows = [];
  for (const fw of frameworks) {
    for (const cmp of cmps) {
      const dir = path.join(root, "reports", profile, fw, cmp);
      const report = read(path.join(dir, "report.json"));
      const loadBase = report.groups.find(
        (group) => group.scenarioId === "load" && group.baseline
      );
      const loadCand = report.groups.find(
        (group) => group.scenarioId === "load" && !group.baseline
      );
      const flows = {};
      for (const group of report.groups.filter((entry) => !entry.baseline)) {
        flows[group.scenarioId] = {
          followupInputToNextPaint: median(
            group.metrics["action.followup-input-to-next-paint"]
          ),
          followupInputToNextPaintExcluded: excluded(
            group.metrics["action.followup-input-to-next-paint"]
          ),
          inputToNextPaint: median(group.metrics["action.input-to-next-paint"]),
          inputToNextPaintExcluded: excluded(
            group.metrics["action.input-to-next-paint"]
          ),
          reasons: group.correctness.reasons,
          status: flowStatus(group.correctness),
        };
      }
      rows.push({
        fixture: loadCand.fixtureId,
        flows,
        framework: fw,
        load: {
          baseline: Object.fromEntries(
            loadKeys.map((key) => [key, median(loadBase.metrics[key])])
          ),
          baselineFixture: loadBase.fixtureId,
          comparisons: Object.fromEntries(
            compared.map((metric) => [
              metric,
              readComparison(dir, metric, loadCand.fixtureId),
            ])
          ),
          correctness: loadCand.correctness,
          lcpRoles: lcpRoles(loadCand.lcpAttribution),
          medians: Object.fromEntries(
            loadKeys.map((key) => [key, median(loadCand.metrics[key])])
          ),
          p75: Object.fromEntries(
            loadKeys.map((key) => [key, p75(loadCand.metrics[key])])
          ),
        },
        product: cmp,
        profile,
      });
    }
  }
  return {
    conditions: conditionsByProfile[profile],
    rows,
  };
}

process.stdout.write(
  `${JSON.stringify(
    {
      desktop: profileRows("desktop"),
      mobile: profileRows("mobile"),
    },
    null,
    2
  )}\n`
);
