import { writeFile } from "node:fs/promises";

import { decodeRunConfig, runBenchmarkPromise } from "@cookiebench/runner";
import { expect, test } from "@playwright/test";

import { cellConfig, loadApps, profiles } from "../src/index.ts";

// Every app builds, serves and passes load, accept and reject on its
// baseline and its product, from the configuration the matrix generates.
for (const app of loadApps()) {
  test.describe(app.directory, () => {
    // Static apps ask the hosted API directly. Match the country that the
    // fixture server supplies to SSR, even when CI runs outside that country.
    if ("static" in app.serve) {
      test.use({
        extraHTTPHeaders: {
          [`x-${app.product}-country`]: profiles.desktop.region,
        },
      });
    }
    test("enforces the declared consent flow", async () => {
      test.setTimeout(240_000);
      // c15t's Astro integration once rendered accepted returning visitors
      // without the banner; this app keeps that regression covered.
      const returning = app.directory === "benchmarks/with-c15t-astro";
      const config = decodeRunConfig(
        cellConfig({
          app,
          arms: [{ product: app.product }],
          iterations: 1,
          profile: "desktop",
          scenarios: [
            "load",
            "accept",
            "reject",
            // Angular updates its switch state after the click returns.
            // Exercise the real Save flow, including the persisted choice.
            ...(app.framework === "angular" ? ["save"] : []),
            ...(returning ? ["returning-accepted"] : []),
          ],
          // SDKs that load their engine on the first interaction fetch those
          // chunks during the first accept or reject; a warmup encodes them
          // before the measured visit, as the published protocol's do.
          warmups: 1,
        })
      );
      const result = await runBenchmarkPromise(config);
      const output = test.info().outputPath("result.json");
      await writeFile(output, JSON.stringify(result, null, 2));
      await test.info().attach(`${app.name}-${app.product}-result`, {
        contentType: "application/json",
        path: output,
      });
      expect(result.samples).toHaveLength(
        config.fixtures.length * config.scenarios.length
      );
      for (const sample of result.samples) {
        const label = `${sample.fixtureId}/${sample.scenarioId}`;
        expect(sample.failures, label).toEqual([]);
        expect(sample.status, label).toBe("passed");
        expect(sample.diagnostics?.browserErrors, label).toEqual([]);
        const fixture = config.fixtures.find(
          (entry) => entry.id === sample.fixtureId
        );
        // A redirect on just the SDK-free page gives the product a head
        // start of one round trip. SvelteKit canonicalizes its base path.
        if (app.framework === "sveltekit" && sample.scenarioId === "load") {
          expect(sample.diagnostics?.requests, label).not.toContainEqual(
            expect.objectContaining({ resourceType: "Document", status: 308 })
          );
        }
        if (
          returning &&
          !fixture?.baseline &&
          ["accept", "reject"].includes(sample.scenarioId)
        ) {
          for (const key of ["action.consent-effective", "action.dismissed"]) {
            expect(
              sample.measurements.find((measurement) => measurement.key === key)
                ?.status,
              `${label}/${key}`
            ).toBe("measured");
          }
        }
      }
    });
  });
}
