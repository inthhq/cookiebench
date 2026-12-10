import path from "node:path";

import { backendUrl } from "@cookiebench/fixture-support/backend";
import { withConsentManifest } from "c15t/next/build";
import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@cookiebench/fixture-support"],
  // Turbopack compiles only files under its root, and the fixture imports
  // packages from the workspace root.
  turbopack: { root: path.resolve(import.meta.dirname, "../..") },
};
// The build bundles the backend's policy manifest, so the server resolves
// each visitor without a runtime manifest or /init request.
export default withConsentManifest(config, { backendURL: backendUrl });
