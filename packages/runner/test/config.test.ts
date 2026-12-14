import { expect, test } from "vitest";

import { decodeRunConfig } from "../src/config.ts";
import { referenceRunConfig } from "../src/reference.ts";

test("new mobile runs require an explicit touch and user-agent profile", () => {
  const config = referenceRunConfig();
  const mobile = { ...config, profile: { ...config.profile, isMobile: true } };
  expect(() => decodeRunConfig(mobile)).toThrow();
  expect(() =>
    decodeRunConfig({
      ...mobile,
      profile: { ...mobile.profile, hasTouch: true },
    })
  ).toThrow();
  expect(
    decodeRunConfig({
      ...mobile,
      profile: {
        ...mobile.profile,
        hasTouch: true,
        userAgent: "Recorded mobile UA",
      },
    }).profile.hasTouch
  ).toBe(true);
});

test("new runs require deployment classification and a backend-free baseline", () => {
  const config = referenceRunConfig();
  const [fixture] = config.fixtures;
  if (!fixture) {
    throw new Error("Missing reference fixture");
  }
  const { deployment, ...historical } = fixture;
  expect(deployment).toEqual({ assets: "local", backend: "controlled-local" });
  expect(() => decodeRunConfig({ ...config, fixtures: [historical] })).toThrow(
    /deployment/u
  );
  expect(() =>
    decodeRunConfig({ ...config, fixtures: [{ ...fixture, baseline: true }] })
  ).toThrow(/baselines/u);
  expect(decodeRunConfig(config).fixtures[0]?.deployment?.backend).toBe(
    "controlled-local"
  );
  expect(
    decodeRunConfig({
      ...config,
      fixtures: [
        {
          ...fixture,
          deployment: { assets: "mixed", backend: "remote-service" },
        },
      ],
    }).fixtures[0]?.deployment?.backend
  ).toBe("remote-service");
});
