import { backendUrl } from "@cookiebench/fixture-support/backend";
import {
  baselineWithoutPrefetch,
  pageStyle,
} from "@cookiebench/fixture-support/vite";
import { consentManifest } from "@inth/vue/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      input: { baseline: "baseline.html", cmp: "index.html" },
    },
  },
  plugins: [
    vue(),
    pageStyle(),
    consentManifest({ projectUrl: backendUrl }),
    baselineWithoutPrefetch(),
  ],
});
