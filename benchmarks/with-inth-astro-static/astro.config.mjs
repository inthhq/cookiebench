import { fileURLToPath } from "node:url";

import { backendUrl } from "@cookiebench/fixture-support/backend";
import { inthCategories } from "@cookiebench/fixture-support/workload";
import inth, { hosted } from "@inth/astro";
import { defineConfig } from "astro/config";

// Static output has no server, so the page asks /v1/consent/init from the
// browser in hosted() mode. The baseline builds second, into dist/baseline.html,
// so one static server serves both pages.
const baseline = process.env.COOKIEBENCH_BASELINE === "1";
export default defineConfig({
  build: { format: baseline ? "file" : "directory" },
  integrations: baseline
    ? []
    : [
        inth({
          clientEntrypoint: fileURLToPath(
            new URL("src/inth.client.ts", import.meta.url)
          ),
          consentCategories: [...inthCategories],
          mode: hosted(),
          projectUrl: backendUrl,
        }),
      ],
  output: "static",
  srcDir: baseline ? "./baseline" : "./src",
  // Keep the consent page the first build wrote.
  vite: { build: { emptyOutDir: !baseline } },
});
