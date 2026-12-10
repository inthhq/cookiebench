import { backendUrl } from "@cookiebench/fixture-support/backend";
import { consentManifest } from "@inth/svelte/vite";
import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

// The baseline is a second build of the same page without Inth. In one build
// consentManifest puts Inth's first-load code in the chunk every page loads.
const baseline = process.env.COOKIEBENCH_BASELINE === "1";

export default defineConfig({
  plugins: baseline
    ? [
        sveltekit({
          adapter: adapter({ out: "build-baseline" }),
          files: { appTemplate: "src/app.html", src: "baseline" },
          outDir: ".svelte-kit-baseline",
          paths: { base: "/baseline" },
        }),
      ]
    : [
        // The build bundles the backend's policy manifest into the server, so
        // it resolves each visitor without a runtime manifest or /init
        // request. A failed fetch stops the build instead of falling back to
        // /init at runtime.
        consentManifest({ onBuildError: "fail", projectUrl: backendUrl }),
        sveltekit({ adapter: adapter() }),
      ],
});
