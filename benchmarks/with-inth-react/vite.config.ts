import { consentManifest } from "@inth/react/build";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

// consentManifest adds its /init prefetch to every HTML entry. The baseline
// page has no consent manager, so it must not send /init.
const baselineWithoutPrefetch = (): Plugin => ({
  name: "baseline-without-prefetch",
  transformIndexHtml: {
    handler: (html, { filename }) =>
      filename.endsWith("baseline.html")
        ? html.replace(
            /<script id="(?:inth|c15t)-initial-data-prefetch">[\s\S]*?<\/script>/u,
            ""
          )
        : html,
    order: "post",
  },
});

export default defineConfig({
  build: {
    rolldownOptions: {
      input: { baseline: "baseline.html", cmp: "index.html" },
    },
  },
  plugins: [
    react(),
    consentManifest({ projectUrl: "https://benchmarks-inth.inth.app" }),
    baselineWithoutPrefetch(),
  ],
});
