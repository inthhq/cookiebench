import { backendUrl } from "@cookiebench/fixture-support/backend";
import { pageStyle } from "@cookiebench/fixture-support/vite";
import { consentManifest } from "@inth/solid/vite";
import solid from "@solidjs/vite-plugin";
import { defineConfig } from "vite";

// Build the baseline separately so it gets neither the Inth prefetch nor
// the static banner that the plugin injects into production HTML.
export default defineConfig(({ mode }) => {
  const baseline = mode === "baseline";
  return {
    build: {
      emptyOutDir: !baseline,
      rolldownOptions: {
        input: baseline ? "baseline.html" : "index.html",
        // Keep Vite's chunking on both pages. A separate Inth chunk calls
        // Solid's event delegation before the entry initializes it.
        output: { codeSplitting: true },
      },
    },
    plugins: [
      solid(),
      pageStyle(),
      !baseline && consentManifest({ projectUrl: backendUrl }),
    ],
  };
});
