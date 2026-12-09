import path from "node:path";

import { pageSelectors } from "@cookiebench/fixture-support/page";
import {
  BRIDGE_GLOBAL,
  productAdapters,
  vendors,
} from "@cookiebench/fixture-support/products";
import type {
  ProductAdapter,
  Vendor,
} from "@cookiebench/fixture-support/products";
import { finalizeFixture } from "@cookiebench/fixture-support/provenance";
import type { FixtureConfig, ScenarioConfig } from "@cookiebench/schema";

import { installedArtifact } from "./apps.ts";
import type { App } from "./apps.ts";
import {
  frameworkPackages,
  profiles,
  protocol,
  scenariosFor,
} from "./protocol.ts";
import type { ProfileName } from "./protocol.ts";
import { workspaceRoot } from "./workspace.ts";

type Fixture = typeof FixtureConfig.Type;
type Scenario = typeof ScenarioConfig.Type;

/** A product the app installs, or a vendor injected into its baseline. */
export type Arm =
  | { readonly product: App["product"] }
  | { readonly vendor: Vendor };

export interface CellSpec {
  readonly app: App;
  readonly arms: readonly Arm[];
  readonly profile: ProfileName;
  /** Serve every arm over HTTPS on this host, for a vendor bound to it. */
  readonly registeredHost?: string;
  readonly scenarios?: readonly string[];
  readonly iterations?: number;
  readonly warmups?: number;
  readonly seed?: number;
  /** The app is already built where the cell runs, so the run skips the build. */
  readonly prebuilt?: boolean;
}

/** Registered-host HTTPS listens this far above the app's plain port. */
const TLS_PORT_OFFSET = 300;
const BUILD_TIMEOUT_MS = 120_000;
const serveScript = path.join(
  workspaceRoot,
  "packages/fixture-support/src/serve.ts"
);

export function armName(arm: Arm) {
  return "vendor" in arm ? arm.vendor : arm.product;
}

function finalize(
  row: Omit<Fixture, "configurationHash" | "provenance">,
  scenarios: readonly Scenario[],
  integrity: string,
  sourceUrl: string | undefined,
  root: string
): Fixture {
  return finalizeFixture(
    { ...row, configurationHash: "", provenance: undefined } as Fixture,
    scenarios,
    integrity,
    sourceUrl ?? "https://github.com/inthhq/cookiebench",
    { workspaceRoot: root }
  );
}

/** How the runner builds and starts the app's server for one cell. */
function fixtureServer(
  app: App,
  region: string,
  tlsPort: number | undefined,
  prebuilt: boolean,
  root: string
) {
  const local = `http://127.0.0.1:${app.port}`;
  const afterHydration = app.vendors?.afterHydration ?? [];
  const serve =
    "static" in app.serve
      ? ["--static", app.serve.static]
      : [
          ...(app.serve.baselineEntry
            ? ["--baseline-entry", app.serve.baselineEntry]
            : []),
          "--",
          ...app.serve.command,
        ];
  return {
    ...(prebuilt ? {} : { build: { args: ["build"], command: "pnpm" } }),
    cwd: app.directory,
    readinessTimeoutMs: BUILD_TIMEOUT_MS,
    readinessUrl: `${local}/health`,
    start: {
      args: [
        path.relative(path.join(root, app.directory), serveScript),
        "--port",
        String(app.port),
        "--geo-country",
        region,
        ...(tlsPort === undefined ? [] : ["--tls-port", String(tlsPort)]),
        ...(app.vendors
          ? [
              "--vendors",
              ...afterHydration.flatMap((name) => ["--after-hydration", name]),
            ]
          : []),
        ...serve,
      ],
      command: "node",
    },
  };
}

/** The run configuration for one cell: the app's baseline and its arms, on one server. */
export function cellConfig(spec: CellSpec, root = workspaceRoot) {
  const { app, profile } = spec;
  const scenarios = scenariosFor(profile, spec.scenarios ?? protocol.scenarios);
  const tlsPort = spec.registeredHost ? app.port + TLS_PORT_OFFSET : undefined;
  const origin = spec.registeredHost
    ? `https://${spec.registeredHost}:${tlsPort}`
    : `http://127.0.0.1:${app.port}`;
  const local = `http://127.0.0.1:${app.port}`;
  const afterHydration = new Set(app.vendors?.afterHydration);
  const server = fixtureServer(
    app,
    profiles[profile].region,
    tlsPort,
    spec.prebuilt ?? false,
    root
  );
  const frameworkPackage = frameworkPackages[app.framework];
  const framework = frameworkPackage
    ? installedArtifact(app, frameworkPackage, root)
    : undefined;
  const frameworkVersion = framework?.version ?? "html";
  const suffix = spec.registeredHost ? "-registered-host" : "";
  const shared = {
    framework: app.framework,
    frameworkVersion,
    schemaVersion: 3 as const,
    server,
    ...(spec.registeredHost ? { resolveHost: "127.0.0.1" as const } : {}),
  };
  const adapter = (selectors: ProductAdapter) => ({
    ...pageSelectors,
    ...selectors,
    serverEventsUrl: `${local}/controlled/events`,
    stateGlobal: BRIDGE_GLOBAL,
  });
  const productAdapter = adapter({
    ...productAdapters[app.product],
    ...(app.adapter as Partial<ProductAdapter>),
  });
  const baseline = {
    ...shared,
    adapter: productAdapter,
    baseline: true,
    deployment: { assets: "local", backend: "none" },
    id: `${app.name}-${app.product}-baseline${suffix}`,
    mode: app.mode,
    presentation: "default",
    product: "baseline",
    revision: app.revision,
    url: `${origin}${app.baselinePath}`,
    version: frameworkVersion,
  } as const;
  const rows = [
    finalize(
      baseline,
      scenarios,
      framework?.integrity ?? "fixture-source-only",
      framework?.sourceUrl,
      root
    ),
    ...spec.arms.map((arm) => {
      if ("vendor" in arm) {
        const vendor = vendors[arm.vendor];
        const hydration = afterHydration.has(arm.vendor)
          ? "-after-hydration"
          : "";
        return finalize(
          {
            ...shared,
            adapter: adapter(vendor.adapter),
            artifactPolicy: "mutable-network",
            baseline: false,
            deployment: { assets: "mixed", backend: "remote-service" },
            id: `${app.name}-${arm.vendor}`,
            mode: "hosted",
            presentation: "default",
            product: arm.vendor,
            revision: `article-v1-${vendor.placement.marker}-${vendor.placement.side}${hydration}`,
            url: `${origin}${app.baselinePath}?cmp=${arm.vendor}`,
            version: vendor.version,
          },
          scenarios,
          vendor.artifactIntegrity,
          vendor.sourceUrl,
          root
        );
      }
      const sdk = installedArtifact(app, app.sdk, root);
      return finalize(
        {
          ...shared,
          adapter: productAdapter,
          baseline: false,
          deployment: { assets: "local", backend: "remote-service" },
          id: `${app.name}-${arm.product}`,
          mode: app.mode,
          presentation: "default",
          product: arm.product,
          revision: app.revision,
          url: `${origin}/`,
          version: sdk.version,
        },
        scenarios,
        sdk.integrity,
        sdk.sourceUrl,
        root
      );
    }),
  ];
  return {
    fixtures: rows,
    iterations: spec.iterations ?? protocol.iterations,
    profile: profiles[profile],
    scenarios,
    seed: spec.seed ?? protocol.seed,
    warmups: spec.warmups ?? protocol.warmups,
  };
}
