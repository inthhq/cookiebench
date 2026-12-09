import { fileURLToPath } from "node:url";

import { backendUrl } from "@cookiebench/fixture-support/backend";
import { inthCategories } from "@cookiebench/fixture-support/workload";

const baseline = process.env.COOKIEBENCH_BASELINE === "1";
export default defineNuxtConfig({
  alias: {
    "#fixture-app": fileURLToPath(
      new URL(
        baseline ? "./app/baseline.vue" : "./app/consent.vue",
        import.meta.url
      )
    ),
  },
  app: { baseURL: baseline ? "/baseline/" : "/" },
  buildDir: baseline ? ".nuxt-baseline" : ".nuxt",
  compatibilityDate: "2026-09-27",
  inth: {
    consentCategories: [...inthCategories],
    onBuildError: "fail",
    projectUrl: backendUrl,
  },
  modules: baseline ? [] : ["@inth/nuxt"],
  nitro: { output: { dir: baseline ? ".output-baseline" : ".output" } },
});
