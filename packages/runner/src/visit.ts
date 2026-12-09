import type { DeviceProfile } from "@cookiebench/schema";
import type { BrowserContextOptions } from "playwright";

import { installObserver, installVitals } from "./browser-observer.ts";
import type { ObserverConfig } from "./browser-observer.ts";
import { installNavigationCapture } from "./navigation.ts";

/** The CDP binding through which each document publishes its evidence. */
export const CAPTURE_BINDING = "__cookiebenchCapture";

/** The device emulation every visit to a fixture runs under. */
export function contextOptions(profile: DeviceProfile): BrowserContextOptions {
  return {
    deviceScaleFactor: profile.deviceScaleFactor,
    hasTouch: profile.hasTouch,
    isMobile: profile.isMobile,
    locale: profile.locale,
    userAgent: profile.userAgent,
    viewport: profile.viewport,
  };
}

/**
 * The fixture URL a visit loads. Fixtures read `scripts` for the workload
 * size; the controlled server files its events under `token`.
 */
export function measuredUrl(
  fixtureUrl: string,
  scriptCount: number,
  token?: string
): string {
  const url = new URL(fixtureUrl);
  url.searchParams.set("scripts", String(scriptCount));
  if (token !== undefined) {
    url.searchParams.set("token", token);
  }
  return url.href;
}

/**
 * The production collector as one init script. The order matters:
 * installVitals reads the `window.__bench` that installObserver creates, and
 * web-vitals' IIFE defines the `webVitals` global that installVitals calls.
 */
export function collectorInitScript(
  config: ObserverConfig,
  vitalsSource: string
): string {
  return `(${installObserver.toString()})(${JSON.stringify(config)});\n${vitalsSource}\nwindow.webVitals = webVitals;\n(${installVitals.toString()})();\n(${installNavigationCapture.toString()})(${JSON.stringify(CAPTURE_BINDING)}, ${JSON.stringify(config.stateGlobal)});`;
}
