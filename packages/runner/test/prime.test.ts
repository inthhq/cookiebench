import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import type { FixtureConfig, Sample } from "@cookiebench/schema";
import { expect, it } from "vitest";

import {
  guardColdEncoding,
  readEncodingMisses,
  sampleEncodingLog,
} from "../src/prime.ts";

const sample: Sample = {
  attempt: 1,
  failures: [],
  fixtureId: "fixture",
  id: "6f1d2c1e-6c55-4b52-9d8a-0c3c8f1e2a10",
  iteration: 0,
  measurements: [],
  runId: "0b0c7a43-7a8f-4c5e-9a55-1b3e2d4c5f60",
  scenarioId: "load",
  status: "passed",
};
const miss = { at: 1, bytes: 400_000, durationMs: 530, source: "/_nuxt/a.js" };

/** A fixture whose server answers the encoding log with the given response. */
async function serving(status: number, body: string) {
  const server = createServer((_, response) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(body);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return {
    [Symbol.asyncDispose]: async () => {
      server.close();
      await once(server, "close");
    },
    fixture: {
      server: { readinessUrl: `http://127.0.0.1:${port}/health` },
    } as FixtureConfig,
  };
}

it("marks a sample incomplete when the server encoded on demand during it", () => {
  const guarded = guardColdEncoding(sample, [miss], [miss, miss]);
  expect(guarded.status).toBe("incomplete");
  expect(guarded.failures).toEqual([
    expect.objectContaining({ code: "server-cold-encoding" }),
  ]);
  expect(guarded.diagnostics?.serverColdEncodings).toEqual([miss]);
});

it("leaves samples alone without new work or without a server log", () => {
  expect(guardColdEncoding(sample, [miss], [miss])).toBe(sample);
  expect(guardColdEncoding(sample, undefined, [miss])).toBe(sample);
  expect(
    guardColdEncoding({ ...sample, status: "failed" }, [], [miss]).status
  ).toBe("failed");
});

it("does not clear a sample whose encoding log could not be read", () => {
  const guarded = guardColdEncoding(sample, [miss], {
    unreadable: "TimeoutError: The operation was aborted due to timeout",
  });
  expect(guarded.status).toBe("incomplete");
  expect(guarded.failures).toEqual([
    expect.objectContaining({ code: "server-encoding-log-unavailable" }),
  ]);
  expect(guarded.diagnostics?.serverEncodingLogError).toContain("timeout");
});

it("treats only a 404 as a server without an encoding log", async () => {
  {
    await using absent = await serving(404, "Not found");
    expect(await readEncodingMisses(absent.fixture)).toBeUndefined();
  }
  {
    await using logged = await serving(200, JSON.stringify([miss]));
    expect(await readEncodingMisses(logged.fixture)).toEqual([miss]);
  }
  {
    await using failing = await serving(503, "starting");
    await expect(readEncodingMisses(failing.fixture)).rejects.toThrow(
      /HTTP 503/u
    );
    expect(await sampleEncodingLog(failing.fixture)).toEqual({
      unreadable: expect.stringContaining("HTTP 503"),
    });
  }
  {
    await using malformed = await serving(200, "{}");
    await expect(readEncodingMisses(malformed.fixture)).rejects.toThrow(
      /did not return a list/u
    );
  }
});

it("records a server that stopped answering as unreadable, not absent", async () => {
  let fixture: FixtureConfig;
  {
    await using stopped = await serving(200, "[]");
    ({ fixture } = stopped);
  }
  await expect(readEncodingMisses(fixture)).rejects.toThrow();
  expect(await sampleEncodingLog(fixture)).toEqual({
    unreadable: expect.any(String),
  });
});
