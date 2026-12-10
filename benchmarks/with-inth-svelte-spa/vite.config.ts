import { backendUrl } from "@cookiebench/fixture-support/backend";
import {
  baselineWithoutPrefetch,
  pageStyle,
} from "@cookiebench/fixture-support/vite";
import { consentManifest } from "@inth/svelte/vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      input: { baseline: "baseline.html", cmp: "index.html" },
    },
  },
  plugins: [
    svelte(),
    pageStyle(),
    ...consentManifest({ projectUrl: backendUrl }),
    baselineWithoutPrefetch(),
  ],
});
