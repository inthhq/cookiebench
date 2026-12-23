import { readFileSync } from "node:fs";
import path from "node:path";

import type {
  DeviceProfile,
  Framework,
  ScenarioConfig,
} from "@cookiebench/schema";

import { workspaceRoot } from "./workspace.ts";

const readJson = <T>(file: string): T =>
  JSON.parse(readFileSync(path.join(workspaceRoot, file), "utf-8")) as T;

export type ProfileName = "desktop" | "mobile";
export const profileNames: readonly ProfileName[] = ["desktop", "mobile"];

/**
 * Desktop uses a browser user agent: Usercentrics treats HeadlessChrome as a
 * bot and shows no banner.
 */
export const profiles: Record<ProfileName, typeof DeviceProfile.Type> = {
  desktop: readJson("benchmarks/profiles/desktop.json"),
  mobile: readJson("benchmarks/profiles/mobile.json"),
};

/** Every scenario a run can name. An ID means the same conditions everywhere. */
export const scenarioCatalog: readonly (typeof ScenarioConfig.Type)[] =
  readJson("benchmarks/scenarios.json");

/** The published protocol: what every matrix cell runs. */
export const protocol = {
  iterations: 15,
  scenarios: ["load", "accept", "reject", "save"],
  seed: 20_261_207,
  warmups: 3,
} as const;

/**
 * Mobile visits get 10 s where desktop gets 5 s. On the throttled connection
 * Ketch's 340 KB SDK lands at about 4.2 s and its banner after 5 s, so the
 * load window ended first and the flows gave up waiting to click. c15t React
 * fetches its deferred writer chunk at about 4.95 s, which left some visits
 * with a request in flight at the cutoff. The load window sets which requests
 * count as initial and how long blocking is summed, so it widens for every
 * arm alike. Flow windows after the click stay as the framework sets them.
 */
const MOBILE_WINDOW_MS = 10_000;

export function scenariosFor(
  profile: ProfileName,
  ids: readonly string[]
): (typeof ScenarioConfig.Type)[] {
  return ids.map((id) => {
    const scenario = scenarioCatalog.find((entry) => entry.id === id);
    if (!scenario) {
      throw new Error(`No scenario ${id} in benchmarks/scenarios.json.`);
    }
    if (profile !== "mobile") {
      return scenario;
    }
    return {
      ...scenario,
      actionDeadlineMs: Math.max(scenario.actionDeadlineMs, MOBILE_WINDOW_MS),
      ...(scenario.action === "load"
        ? {
            observationMs: Math.max(scenario.observationMs, MOBILE_WINDOW_MS),
          }
        : {}),
    };
  });
}

/** The package whose version a framework's rows report; none for a plain page. */
export const frameworkPackages: Record<Framework, string | undefined> = {
  angular: "@angular/core",
  astro: "astro",
  nextjs: "next",
  nuxt: "nuxt",
  react: "react",
  "script-tag": undefined,
  solid: "solid-js",
  svelte: "svelte",
  sveltekit: "@sveltejs/kit",
  "tanstack-start": "@tanstack/react-start",
  vue: "vue",
};
