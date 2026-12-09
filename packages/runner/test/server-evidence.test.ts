import { afterEach, expect, test, vi } from "vitest";

import {
  forbiddenServerEgress,
  readServerEvidence,
} from "../src/server-evidence.ts";

afterEach(() => vi.unstubAllGlobals());
const endpoint = new URL("http://localhost/events");
test.each([
  new Response("[]", { status: 503 }),
  Response.json({ unavailable: "logs lost" }),
  Response.json([{ timestamp: 10, type: "script" }]),
  Response.json([
    { category: "analytics", id: "1", timestamp: "bad", type: "script" },
  ]),
])("does not accept failed or malformed server evidence", async (response) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
  await expect(
    readServerEvidence(endpoint, new AbortController().signal)
  ).rejects.toBeDefined();
});
test("preserves complete events while allowing an empty successful response", async () => {
  const events = [
    { category: "analytics", id: "1", timestamp: 10, type: "script" },
  ];
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json(events))
      .mockResolvedValueOnce(Response.json([]))
  );
  expect(
    await readServerEvidence(endpoint, new AbortController().signal)
  ).toEqual(events);
  expect(
    await readServerEvidence(endpoint, new AbortController().signal)
  ).toEqual([]);
});
const script = (id: string, category: string, timestamp: number) => ({
  category,
  id,
  timestamp,
  type: "script",
});
test("server egress is checked against the permissions in force when the server saw it", () => {
  const failures = forbiddenServerEgress(
    [
      script("before", "marketing", 1000),
      script("allowed-after", "analytics", 1100),
      script("forbidden-after", "marketing", 1200),
      script("after-window", "marketing", 2001),
      { timestamp: 1000, type: "consent" },
    ],
    { endEpochMs: 2000, inputEpochMs: 1050 },
    [],
    ["analytics"]
  );
  expect(failures.map((failure) => failure.message)).toEqual([
    "Controlled server confirmed before in forbidden category marketing",
    "Controlled server confirmed forbidden-after in forbidden category marketing",
  ]);
  expect(
    forbiddenServerEgress(
      [script("no-input", "analytics", 1000)],
      { endEpochMs: 2000, inputEpochMs: undefined },
      ["analytics"],
      []
    )
  ).toEqual([]);
});
