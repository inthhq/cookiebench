import { describe, expect, it } from "vitest";

import {
  byteInconsistencies,
  classifyHostname,
  networkAtDeadline,
  partitionNetwork,
} from "../src/network.ts";

describe("passive network attribution", () => {
  it("compares parsed hosts rather than substrings or URL paths", () => {
    const page = "https://shop.example/";
    expect(classifyHostname("https://shop.example/asset.js", page)).toBe(
      "first-party"
    );
    expect(
      classifyHostname("https://shop.example.evil.test/asset.js", page)
    ).toBe("third-party");
    expect(
      classifyHostname("https://vendor.test/shop.example/asset.js", page)
    ).toBe("third-party");
    expect(classifyHostname("https://cdn.shop.example/asset.js", page)).toBe(
      "third-party"
    );
    expect(classifyHostname("data:text/plain,shop.example", page)).toBe(
      "other"
    );
  });
});

describe("actual-input network windows", () => {
  it("excludes late requests and completion bytes beyond the deadline", () => {
    const started = {
      finished: false,
      hostname: "shop.test",
      id: "request",
      party: "first-party" as const,
      phase: "initial" as const,
      resourceType: "Script",
      startedAt: 10,
      url: "https://shop.test/asset.js",
      wallTimeMs: 1000,
    };
    const revisions = [
      { at: 1000, request: started },
      { at: 1005, request: { ...started, encodedBodyBytes: 50 } },
      {
        at: 1010,
        request: {
          ...started,
          encodedBodyBytes: 100,
          finished: true,
          transferBytes: 200,
        },
      },
      { at: 1011, request: { ...started, id: "late", wallTimeMs: 1011 } },
    ];
    const cutoff = networkAtDeadline(revisions, 1007);
    expect(cutoff).toEqual([{ ...started, encodedBodyBytes: 50 }]);
    expect(networkAtDeadline(revisions, 1010)).toHaveLength(1);
    expect(networkAtDeadline(revisions, 1012)).toHaveLength(2);
  });
  it("keeps requests before dispatched input in the initial phase", () => {
    const base = {
      finished: true,
      hostname: "shop.test",
      id: "request",
      party: "first-party" as const,
      phase: "initial" as const,
      resourceType: "Script",
      startedAt: 10,
      url: "https://shop.test/asset.js",
    };
    const requests = [
      { ...base, wallTimeMs: 1099.9 },
      { ...base, wallTimeMs: 1100 },
      { ...base, wallTimeMs: 1101 },
    ];
    expect(
      partitionNetwork(requests, 1100).map((request) => request.phase)
    ).toEqual(["initial", "deferred", "deferred"]);
    expect(
      partitionNetwork(requests).every((request) => request.phase === "initial")
    ).toBe(true);
    expect(requests.every((request) => request.phase === "initial")).toBe(true);
  });
});

describe("per-request byte consistency", () => {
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
  it("accepts a tiny compressed body whose transfer exceeds its decoded size", () => {
    expect(
      byteInconsistencies({
        ...row,
        contentEncoding: "gzip",
        decodedBodyBytes: 2,
        encodedBodyBytes: 22,
        transferBytes: 300,
      })
    ).toEqual([]);
  });
  it("rejects identity bodies whose decoded size differs from the encoded body", () => {
    // The Nuxt rel=prefetch shape: network bytes arrived, decoded dataLength stayed 0.
    expect(
      byteInconsistencies({
        ...row,
        decodedBodyBytes: 0,
        encodedBodyBytes: 3016,
        transferBytes: 3402,
      })
    ).toEqual([
      "identity-encoded decoded body 0 B differs from encoded body 3016 B",
    ]);
    expect(
      byteInconsistencies({
        ...row,
        contentEncoding: "br",
        encodedBodyBytes: 500,
        transferBytes: 400,
      })
    ).toEqual(["transfer 400 B is smaller than encoded body 500 B"]);
    expect(byteInconsistencies({ ...row, transferBytes: 0 })).toEqual([
      "uncached response reported zero transfer bytes",
    ]);
    expect(
      byteInconsistencies({ ...row, fromCache: true, transferBytes: 0 })
    ).toEqual([]);
    // Chromium reports CORS preflight exchanges with zero encodedDataLength.
    expect(
      byteInconsistencies({
        ...row,
        method: "OPTIONS",
        preflight: true,
        transferBytes: 0,
      })
    ).toEqual([]);
  });
});
