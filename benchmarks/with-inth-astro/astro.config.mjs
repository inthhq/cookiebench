import { fileURLToPath } from "node:url";

import node from "@astrojs/node";
import { backendUrl } from "@cookiebench/fixture-support/backend";
import { inthCategories } from "@cookiebench/fixture-support/workload";
import inth from "@inth/astro";
import { defineConfig } from "astro/config";

const baseline = process.env.COOKIEBENCH_BASELINE === "1";
export default defineConfig({
  adapter: node({ mode: "standalone" }),
  base: baseline ? "/baseline" : "/",
  integrations: baseline
    ? []
    : [
        inth({
          clientEntrypoint: fileURLToPath(
            new URL("src/inth.client.ts", import.meta.url)
          ),
          consentCategories: [...inthCategories],
          onBuildError: "fail",
          projectUrl: backendUrl,
        }),
      ],
  outDir: baseline ? "./dist-baseline" : "./dist",
  output: "server",
  srcDir: baseline ? "./baseline" : "./src",
});
