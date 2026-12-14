import { describe, expect, it } from "vitest";

import type { BrowserObservations } from "../src/browser-observer.ts";
import {
  interactionDuration,
  longTaskBlocking,
  measured,
  measurementsFor,
  missingRequiredMeasurements,
} from "../src/measure.ts";
import { referenceFixture, referenceScenario } from "../src/reference.ts";

const pageMetrics = [
  "page.primary-content-paint",
  "page.lcp",
  "page.fcp",
  "page.ttfb",
  "page.cls",
];
const observations = (): BrowserObservations => ({
  events: [],
  frameIntervals: [],
  inputs: [],
  longTasks: [],
  observationEndedAt: 5245,
  observerCallbacks: 1,
  primaryContentPaintAt: 4868,
  stateHistory: [],
  supported: ["element", "largest-contentful-paint", "paint", "layout-shift"],
  vitals: {
    CLS: { entries: [{ startTime: 4900, value: 0.1 }], value: 0.1 },
    FCP: { entries: [{ startTime: 200 }], value: 200 },
    LCP: { entries: [{ startTime: 4868 }], value: 4868 },
    TTFB: { entries: [{ responseStart: 180 }], value: 180 },
  },
});

describe("page observations without a trusted action input", () => {
  it.each(["accept", "save"] as const)(
    "withholds page metrics for an unstarted %s and retains raw evidence and bounded network data",
    (action) => {
      const data = observations();
      const before = structuredClone(data);
      const metrics = measurementsFor(
        data,
        [],
        referenceScenario({ action, observationMs: 1500 }),
        referenceFixture()
      );
      for (const key of pageMetrics) {
        expect(metrics.find((metric) => metric.key === key)).toMatchObject({
          reason: expect.stringContaining("No trusted action input"),
          status: "unavailable",
        });
        expect(metrics.find((metric) => metric.key === key)).not.toHaveProperty(
          "value"
        );
      }
      expect(
        metrics.find((metric) => metric.key === "initial.transfer")
      ).toMatchObject({ status: "measured", value: 0 });
      expect(data).toEqual(before);
    }
  );

  it.each(["load", "accept"] as const)(
    "preserves page metrics for a bounded %s visit",
    (action) => {
      const data = observations();
      if (action === "accept") {
        data.input = {
          at: 4000,
          handlerObservedAt: 4001,
          target: "#accept",
          type: "pointerdown",
        };
      }
      data.deadlineAt = 5500;
      const metrics = measurementsFor(
        data,
        [],
        referenceScenario({
          action,
          observationMs: action === "load" ? 5500 : 1500,
        }),
        referenceFixture()
      );
      for (const key of pageMetrics) {
        expect(metrics.find((metric) => metric.key === key)?.status).toBe(
          "measured"
        );
      }
      expect(metrics.find((metric) => metric.key === "page.lcp")).toMatchObject(
        {
          status: "measured",
          value: 4868,
        }
      );
    }
  );
});

describe("right-censored LCP", () => {
  const load = referenceScenario({ action: "load", observationMs: 5000 });
  const lcp = (data: BrowserObservations) =>
    measurementsFor(data, [], load, referenceFixture()).find(
      (metric) => metric.key === "page.lcp"
    );

  it.each([
    [{ elementTiming: true, imageComplete: false, present: true }, "loading"],
    [{ elementTiming: true, imageComplete: true, present: true }, "paint"],
    [{ elementTiming: false, present: false }, "not in the document"],
  ])(
    "withholds an earlier text candidate when primary content is %o",
    (primaryContentAtCutoff, reason) => {
      const data = {
        ...observations(),
        lcpAttribution: { role: "other" as const, size: 900, tag: "P" },
        primaryContentAtCutoff,
        primaryContentPaintAt: undefined,
        vitals: { LCP: { entries: [], value: 3140 } },
      };
      expect(lcp(data)).toMatchObject({
        reason: expect.stringContaining(reason),
        status: "unavailable",
      });
    }
  );

  it("keeps LCP once the timed primary content painted by cutoff", () => {
    expect(
      lcp({
        ...observations(),
        primaryContentAtCutoff: {
          elementTiming: true,
          imageComplete: true,
          present: true,
        },
      })
    ).toMatchObject({ status: "measured", value: 4868 });
  });
});

it("requires load vitals only for load visits while retaining missing action metrics", () => {
  const metrics = [
    measured("page.lcp", "ms", undefined, "native"),
    measured("page.fcp", "ms", undefined, "native"),
    measured("page.cls", "score", undefined, "native"),
    measured("initial.transfer", "bytes", 100, "cdp"),
    measured("banner.visible", "ms", 20, "observer"),
  ];
  expect(
    missingRequiredMeasurements(metrics, referenceScenario({ action: "load" }))
  ).toHaveLength(3);
  expect(
    missingRequiredMeasurements(
      metrics,
      referenceScenario({ action: "withdraw" })
    )
  ).toEqual([]);
  expect(metrics[0].status).toBe("unavailable");
  const unavailableTransfer = [
    ...metrics,
    measured("initial.transfer", "bytes", undefined, "cdp"),
  ];
  expect(
    missingRequiredMeasurements(
      unavailableTransfer,
      referenceScenario({ action: "accept" })
    )
  ).toHaveLength(1);
});

it("preserves measured zero and missing values separately", () => {
  expect(measured("initial.transfer", "bytes", 0, "test")).toMatchObject({
    status: "measured",
    value: 0,
  });
  expect(
    measured("initial.transfer", "bytes", undefined, "test")
  ).toMatchObject({ status: "unavailable" });
  expect(measured("page.lcp", "ms", Number.NaN, "test")).toMatchObject({
    status: "unavailable",
  });
});

describe("input attribution", () => {
  it("does not substitute a later page interaction for a censored CMP input", () => {
    const data = {
      events: [
        {
          duration: 80,
          interactionId: 7,
          name: "pointerdown",
          processingEnd: 170,
          processingStart: 160,
          startTime: 150,
        },
      ],
      frameIntervals: [],
      input: {
        at: 100,
        handlerObservedAt: 103,
        target: "#accept",
        type: "pointerdown",
      },
      inputs: [
        {
          at: 100,
          handlerObservedAt: 103,
          target: "#accept",
          type: "pointerdown",
        },
        {
          at: 150,
          handlerObservedAt: 160,
          target: "#page",
          type: "pointerdown",
        },
      ],
      longTasks: [],
      observerCallbacks: 1,
      stateHistory: [],
      supported: ["event"],
      vitals: {},
    };
    expect(interactionDuration(data)).toBeUndefined();
    expect(interactionDuration(data, "#page")).toBe(80);
  });
});

describe("fixed long-task windows", () => {
  it("includes blocking that began before the input and clips it at the window end", () => {
    expect(longTaskBlocking([{ duration: 100, startTime: 50 }], 100, 200)).toBe(
      50
    );
    expect(longTaskBlocking([{ duration: 200, startTime: 50 }], 100, 180)).toBe(
      80
    );
    expect(longTaskBlocking([{ duration: 100, startTime: 200 }], 0, 200)).toBe(
      0
    );
  });
});

describe("phase byte totals", () => {
  const row = {
    finished: true,
    hostname: "shop.test",
    id: "request",
    party: "first-party" as const,
    phase: "initial" as const,
    resourceType: "Script",
    startedAt: 10,
    status: 200,
    url: "https://shop.test/asset.js",
    wallTimeMs: 1000,
  };
  it("withholds every phase byte total when one request is inconsistent", () => {
    const metrics = measurementsFor(
      {
        events: [],
        frameIntervals: [],
        inputs: [],
        longTasks: [],
        observerCallbacks: 0,
        stateHistory: [],
        supported: [],
        vitals: {},
      },
      [
        {
          ...row,
          byteInconsistencies: [
            "transfer 400 B is smaller than encoded body 500 B",
          ],
          decodedBodyBytes: 900,
          encodedBodyBytes: 500,
          transferBytes: 400,
        },
      ],
      referenceScenario({ action: "load" }),
      referenceFixture()
    );
    for (const key of ["transfer", "encoded-body", "decoded-body"]) {
      expect(
        metrics.find((metric) => metric.key === `initial.${key}`)
      ).toMatchObject({
        reason: expect.stringContaining("smaller than encoded body"),
        status: "unavailable",
      });
    }
  });
});

function initialTransfer(rows: Parameters<typeof measurementsFor>[1]) {
  return measurementsFor(
    {
      events: [],
      frameIntervals: [],
      inputs: [],
      longTasks: [],
      observerCallbacks: 0,
      stateHistory: [],
      supported: [],
      vitals: {},
    },
    rows,
    referenceScenario({ action: "load" }),
    referenceFixture()
  ).find((metric) => metric.key === "initial.transfer");
}

describe("byte totals with incomplete exchanges", () => {
  const base = {
    hostname: "shop.test",
    party: "first-party" as const,
    phase: "initial" as const,
    resourceType: "Fetch",
    startedAt: 10,
    url: "https://shop.test/api",
    wallTimeMs: 1000,
  };
  const done = {
    ...base,
    decodedBodyBytes: 10,
    encodedBodyBytes: 10,
    finished: true,
    id: "done",
    status: 200,
    transferBytes: 200,
  };
  it("counts a request with no response by the cutoff as zero bytes", () => {
    expect(
      initialTransfer([
        done,
        {
          ...base,
          decodedBodyBytes: 0,
          encodedBodyBytes: 0,
          finished: false,
          id: "pending",
          noResponse: "pending-at-cutoff",
          transferBytes: 0,
        },
      ])
    ).toMatchObject({ status: "measured", value: 200 });
  });
  it("counts an exchange the page cancelled after its response began", () => {
    expect(
      initialTransfer([
        done,
        {
          ...base,
          cancelledAfterResponse: true,
          decodedBodyBytes: 0,
          encodedBodyBytes: 0,
          failed: "net::ERR_ABORTED",
          finished: true,
          id: "consent",
          status: 201,
          transferBytes: 74,
        },
      ])
    ).toMatchObject({ status: "measured", value: 274 });
  });
  it("withholds totals while a started response is incomplete", () => {
    expect(
      initialTransfer([
        done,
        {
          ...base,
          decodedBodyBytes: 40,
          finished: false,
          id: "partial",
          status: 200,
        },
      ])
    ).toMatchObject({ status: "unavailable" });
  });
  it("requires an incomplete initial total from an action visit only when no response was still arriving", () => {
    const required = (
      action: "load" | "accept",
      row: Parameters<typeof measurementsFor>[1][number]
    ) => {
      const scenario = referenceScenario({ action });
      const metrics = measurementsFor(
        {
          events: [],
          frameIntervals: [],
          inputs: [],
          longTasks: [],
          observerCallbacks: 0,
          stateHistory: [],
          supported: [],
          vitals: {},
        },
        [done, row],
        scenario,
        referenceFixture()
      );
      return missingRequiredMeasurements(metrics, scenario)
        .map((metric) => metric.key)
        .includes("initial.transfer");
    };
    // The hero image was still downloading when an early banner took the click.
    const arriving = {
      ...base,
      decodedBodyBytes: 40,
      finished: false,
      id: "hero",
      status: 200,
    };
    expect(required("accept", arriving)).toBe(false);
    expect(required("load", arriving)).toBe(true);
    expect(
      required("accept", {
        ...arriving,
        failed: "net::ERR_CONNECTION_RESET",
        finished: true,
      })
    ).toBe(true);
    expect(
      required("accept", {
        ...done,
        id: "unmeasured",
        transferBytes: undefined,
      })
    ).toBe(true);
  });
});
