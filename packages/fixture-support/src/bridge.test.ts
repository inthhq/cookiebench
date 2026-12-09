import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "./browser.ts";
import {
  controlledWorkload,
  fromInthSnapshot,
  inthWorkload,
} from "./workload.ts";

beforeEach(() => {
  vi.stubGlobal("window", {
    location: { href: "http://localhost/?scripts=3&token=attempt-1" },
  });
  vi.stubGlobal("document", { documentElement: { dataset: {} } });
});
afterEach(() => vi.unstubAllGlobals());

describe("public consent observation bridge", () => {
  it("installs the shared page interaction and resource only once", () => {
    const addEventListener = vi.fn();
    const append = vi.fn();
    const button = { addEventListener, dataset: {} };
    const resource = { dataset: {}, src: "", type: "" };
    vi.stubGlobal("document", {
      createElement: () => resource,
      head: { append },
      querySelector: () => button,
    });
    installPageInteraction();
    installPageInteraction();
    expect(addEventListener).toHaveBeenCalledTimes(1);
    expect(append).toHaveBeenCalledTimes(1);
    expect(resource.src).toBe("/page-assets/reading-list.js");
    expect(resource.dataset).toEqual({ osano: "ESSENTIAL" });
  });
  it("does not infer a choice or persistence from a resolved policy", () => {
    updateBridge({
      effectivePermissions: { measurement: false, necessary: true },
      explicitChoice: null,
      resolution: { status: "matched" },
    });
    expect(initializeBridge()).toMatchObject({
      allowedCategories: [],
      consent: "unset",
      ready: true,
    });
    expect(initializeBridge().resolvedAt).toBeGreaterThanOrEqual(0);
    expect(initializeBridge()).not.toHaveProperty("persistedAt");
  });
  it("ignores required permissions when classifying optional rejection", () => {
    updateBridge({
      effectivePermissions: {
        marketing: false,
        measurement: false,
        necessary: true,
      },
      explicitChoice: {
        categories: {
          marketing: { value: false },
          measurement: { value: false },
          necessary: { value: true },
        },
      },
      resolution: { status: "matched" },
    });
    expect(initializeBridge()).toMatchObject({
      allowedCategories: [],
      consent: "rejected",
    });
  });
  it("reads granted permissions without inventing script executions", () => {
    updateBridge({
      effectivePermissions: { marketing: false, measurement: true },
      explicitChoice: {
        categories: {
          marketing: { value: false },
          measurement: { value: true },
        },
      },
      resolution: { status: "matched" },
    });
    expect(initializeBridge()).toMatchObject({
      allowedCategories: ["measurement"],
      consent: "custom",
      scripts: [],
    });
  });
  it("uses declared workload size and preserves the server correlation token", () => {
    const scripts = controlledWorkload();
    expect(scripts).toHaveLength(3);
    expect(scripts.map((script) => script.category)).toEqual([
      "measurement",
      "marketing",
      "measurement",
    ]);
    expect(
      new URL(scripts[0]?.src ?? "", "http://localhost").searchParams.get(
        "token"
      )
    ).toBe("attempt-1");
  });
  it("builds the workload from a server request's URL", () => {
    const scripts = controlledWorkload(
      new URL("http://fixture/?scripts=1&cbToken=server-1")
    );
    expect(scripts).toHaveLength(1);
    expect(
      new URL(scripts[0]?.src ?? "", "http://localhost").searchParams.get(
        "token"
      )
    ).toBe("server-1");
  });
});

describe("Inth category names", () => {
  it("declare measurement scripts as analytics and still log them as measurement", () => {
    const scripts = inthWorkload();
    expect(scripts.map((script) => script.category)).toEqual([
      "analytics",
      "marketing",
      "analytics",
    ]);
    expect(
      new URL(scripts[0]?.src ?? "", "http://localhost").searchParams.get(
        "category"
      )
    ).toBe("measurement");
  });
  it("report Inth's workload categories under the bridge's names only", () => {
    expect(
      fromInthSnapshot({
        effectivePermissions: {
          analytics: true,
          functionality: true,
          marketing: false,
          necessary: true,
        },
        explicitChoice: {
          categories: {
            analytics: { value: true },
            functionality: { value: true },
            marketing: { value: false },
          },
        },
        resolution: { status: "matched" },
      })
    ).toEqual({
      effectivePermissions: { marketing: false, measurement: true },
      explicitChoice: {
        categories: {
          marketing: { value: false },
          measurement: { value: true },
        },
      },
      resolution: { status: "matched" },
    });
    expect(
      fromInthSnapshot({
        effectivePermissions: {},
        resolution: { status: "pending" },
      }).explicitChoice
    ).toBeNull();
  });
});
