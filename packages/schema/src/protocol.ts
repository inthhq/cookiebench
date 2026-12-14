// How the runner and the fixture server talk. The runner, the fixture server,
// the pages it serves and the matrix all import these, so a route or name
// changes in one place. This module imports nothing, so page code can use it.

/** Routes every fixture server answers besides the app's own pages. */
export const fixtureRoutes = {
  /** Every controlled script request, filtered by `?token=`. */
  controlledEvents: "/controlled/events",
  /** Controlled scripts the page loads once their category is allowed. */
  controlledScript: "/controlled/script",
  /** Representations the server compressed on demand; see `EncodingMiss`. */
  encodingMisses: "/controlled/encoding-misses",
  /** 200 once the server and its upstreams answer. */
  health: "/health",
} as const;

/** The page global every fixture writes its consent state to. */
export const BRIDGE_GLOBAL = "__cookiebench";

/** Where the runner tells a fixture server its run-scoped TLS certificate. */
export const TLS_ENV = {
  cert: "COOKIEBENCH_TLS_CERT",
  key: "COOKIEBENCH_TLS_KEY",
} as const;

/** One response the fixture server compressed on demand instead of from cache. */
export interface EncodingMiss {
  at: number;
  bytes: number;
  durationMs: number;
  source: string;
}
