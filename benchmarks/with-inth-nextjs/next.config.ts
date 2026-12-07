import path from "node:path";

import { withConsentManifest } from "@inth/nextjs/build";
import type { NextConfig } from "next";

import { projectUrl } from "./inth.config.ts";

const config: NextConfig = {
  transpilePackages: ["@cookiebench/fixture-support"],
  // The CookieBench workspace, which sits inside another repository.
  turbopack: { root: path.resolve(import.meta.dirname, "../..") },
};
// The build bundles the backend's policy manifest, so the server resolves
// each visitor without a runtime manifest or /init request. A failed fetch
// stops the build instead of falling back to /init at runtime.
export default withConsentManifest(config, {
  onBuildError: "fail",
  projectUrl,
});
