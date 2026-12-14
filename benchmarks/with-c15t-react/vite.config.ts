import { backendUrl } from "@cookiebench/fixture-support/backend";
import { baselineWithoutPrefetch } from "@cookiebench/fixture-support/vite";
import react from "@vitejs/plugin-react";
import { consentManifest } from "c15t/build";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      input: { baseline: "baseline.html", cmp: "index.html" },
    },
  },
  plugins: [
    react(),
    // Hands the backend URL to hosted() through c15t/generated and adds the
    // inline /init prefetch to index.html, as the React quickstart does.
    consentManifest({ backendURL: backendUrl }),
    baselineWithoutPrefetch(),
  ],
});
