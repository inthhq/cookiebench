import { readFileSync } from "node:fs";
import path from "node:path";

import { buildOutputs } from "@cookiebench/fixture-support/build-outputs";
import { vendors } from "@cookiebench/fixture-support/products";
import { decodeRunConfig } from "@cookiebench/runner";
import { describe, expect, it } from "vitest";

import {
  cellConfig,
  loadApps,
  planMatrix,
  profileNames,
  TLS_PORT_OFFSET,
  workspaceRoot,
} from "../src/index.ts";

const apps = loadApps();

describe("fixture apps", () => {
  it("each listen on their own ports", () => {
    const ports = apps.flatMap((app) => [app.port, app.port + TLS_PORT_OFFSET]);
    expect(new Set(ports).size).toBe(ports.length);
  });

  it("give every framework exactly one app that hosts the vendors", () => {
    const hosts = Map.groupBy(
      apps.filter((app) => app.vendors),
      (app) => app.framework
    );
    for (const framework of new Set(apps.map((app) => app.framework))) {
      expect(hosts.get(framework), framework).toHaveLength(1);
    }
  });

  it("produce run configurations the runner accepts on every profile", () => {
    for (const app of apps) {
      for (const profile of profileNames) {
        const config = cellConfig({
          app,
          arms: [
            { product: app.product },
            ...(app.vendors ? [{ vendor: "ketch" as const }] : []),
          ],
          profile,
        });
        expect(() => decodeRunConfig(config), app.directory).not.toThrow();
      }
    }
  });
});

describe("the matrix plan", () => {
  const cells = planMatrix();

  it("pairs each arm with its app's baseline on one machine", () => {
    for (const cell of cells) {
      expect(cell.arms).toHaveLength(1);
    }
    expect(new Set(cells.map((cell) => cell.id)).size).toBe(cells.length);
  });

  it("measures every vendor on every framework and profile", () => {
    const measured = new Set(
      cells.flatMap((cell) =>
        cell.arms.map(
          (arm) =>
            `${cell.app.framework}/${cell.profile}/${"vendor" in arm ? arm.vendor : arm.product}`
        )
      )
    );
    for (const framework of new Set(apps.map((app) => app.framework))) {
      for (const profile of profileNames) {
        for (const vendor of Object.keys(vendors)) {
          expect(measured).toContain(`${framework}/${profile}/${vendor}`);
        }
      }
    }
  });

  it("serves a registered-host vendor and its own baseline on that host", () => {
    const registered = cells.filter((cell) => cell.registeredHost);
    expect(registered.length).toBeGreaterThan(0);
    for (const cell of registered) {
      const config = cellConfig(cell);
      for (const fixture of config.fixtures) {
        expect(new URL(fixture.url).hostname).toBe(cell.registeredHost);
      }
    }
  });

  it("can put several arms on one machine", () => {
    const grouped = planMatrix({ armsPerCell: 20, profiles: ["desktop"] });
    expect(grouped.length).toBeLessThan(
      planMatrix({ profiles: ["desktop"] }).length
    );
  });
});

it("ignores every framework build output in git and caches it in turbo", () => {
  const gitignore = readFileSync(
    path.join(workspaceRoot, ".gitignore"),
    "utf-8"
  );
  const turbo = JSON.parse(
    readFileSync(path.join(workspaceRoot, "turbo.json"), "utf-8")
  ) as { tasks: { build: { outputs: string[] } } };
  const ignored = new Set(
    gitignore.split("\n").map((line) => line.replace(/\/$/u, ""))
  );
  for (const output of buildOutputs) {
    expect(turbo.tasks.build.outputs).toContain(`${output}/**`);
    expect(ignored, output).toContain(output);
  }
});
