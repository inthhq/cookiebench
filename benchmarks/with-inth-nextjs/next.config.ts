import path from "node:path";

import { backendUrl } from "@cookiebench/fixture-support/backend";
import { withConsentManifest } from "@inth/nextjs/build";
import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@cookiebench/fixture-support"],
  // Turbopack compiles only files under its root, and the fixture imports
  // packages from the workspace root.
  turbopack: { root: path.resolve(import.meta.dirname, "../..") },
};
// The build bundles the backend's policy manifest, so the server resolves
// each visitor without a runtime manifest or /init request. A failed fetch
// stops the build instead of falling back to /init at runtime.
export default withConsentManifest(config, {
  onBuildError: "fail",
  projectUrl: backendUrl,
});
