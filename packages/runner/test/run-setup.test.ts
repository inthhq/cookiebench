import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, test } from "vitest";

import { lockfileHash, packageVersion } from "../src/run-setup.ts";

test("a workspace without a lockfile records it as unavailable", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "cookiebench-lockfile-"));
  try {
    expect(await lockfileHash(root)).toBe("unavailable");
    await writeFile(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: 9\n");
    expect(await lockfileHash(root)).toBe(
      createHash("sha256").update("lockfileVersion: 9\n").digest("hex")
    );
  } finally {
    await rm(root, { force: true, recursive: true });
  }
});

test("an unresolvable package records its version as unavailable", () => {
  expect(packageVersion("cookiebench-package-that-is-not-installed")).toBe(
    "unavailable"
  );
  expect(packageVersion("web-vitals")).toMatch(/^\d+\.\d+\.\d+/u);
});
