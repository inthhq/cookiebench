import { fixtureRoutes } from "@cookiebench/schema/protocol";

import type { PublicSnapshot } from "./browser.ts";

// The controlled scripts a consent manager loads once their category is
// allowed. A module of its own, so a baseline entry that shares the bridge
// with its consent page never downloads this code.

/** The page's URL. A server render passes the request URL instead. */
interface PageUrl {
  readonly searchParams: Pick<URLSearchParams, "get">;
}
const currentPage = (): PageUrl => new URL(window.location.href);

export function controlledScript(
  id: string,
  category = "measurement",
  page = currentPage()
): string {
  const query = new URLSearchParams({ category, id });
  query.set("token", page.searchParams.get("token") ?? "fixture");
  return `${fixtureRoutes.controlledScript}?${query}`;
}

/** The `?scripts=` count of controlled scripts, alternating measurement and marketing. */
export function controlledWorkload(page = currentPage()) {
  const count = Number(page.searchParams.get("scripts") ?? "2");
  if (!Number.isSafeInteger(count) || count < 0 || count > 1000) {
    throw new Error("Invalid controlled script count.");
  }
  return Array.from({ length: count }, (_, index) => {
    const category =
      index % 2 === 0 ? ("measurement" as const) : ("marketing" as const);
    const id = `controlled-${index}`;
    return { category, id, src: controlledScript(id, category, page) };
  });
}

// Inth names CookieBench's measurement category `analytics`. Inth fixtures
// declare scripts under Inth's names and report consent to the bridge under
// CookieBench's. The bridge leaves out Inth's other categories, such as
// `functionality` in the test policy, as c15t's `consentCategories` do.
const toInth = { marketing: "marketing", measurement: "analytics" } as const;

/** The categories every Inth fixture declares, under Inth's names. */
export const inthCategories = ["necessary", "analytics", "marketing"] as const;
const fromInth: Readonly<Record<string, string>> = {
  analytics: "measurement",
  marketing: "marketing",
};

/** {@link controlledWorkload} under the category names Inth's SDK uses. */
export function inthWorkload(page = currentPage()) {
  return controlledWorkload(page).map((script) => ({
    ...script,
    category: toInth[script.category],
  }));
}

function bridgeCategories<T>(
  record: Readonly<Record<string, T>>
): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).flatMap(([category, value]) => {
      const name = Object.hasOwn(fromInth, category)
        ? fromInth[category]
        : undefined;
      return name ? [[name, value]] : [];
    })
  );
}

/** An Inth snapshot under the bridge's category names. */
export function fromInthSnapshot(snapshot: {
  effectivePermissions: Readonly<Record<string, boolean>>;
  explicitChoice?: PublicSnapshot["explicitChoice"] | undefined;
  resolution: PublicSnapshot["resolution"];
}): PublicSnapshot {
  return {
    effectivePermissions: bridgeCategories(snapshot.effectivePermissions),
    explicitChoice: snapshot.explicitChoice
      ? { categories: bridgeCategories(snapshot.explicitChoice.categories) }
      : null,
    resolution: snapshot.resolution,
  };
}
