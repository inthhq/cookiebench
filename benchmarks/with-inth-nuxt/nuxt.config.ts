import { fileURLToPath } from "node:url";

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
    consentCategories: ["necessary", "analytics", "marketing"],
    projectUrl: "https://benchmarks-inth.inth.app",
  },
  modules: baseline ? [] : ["@inth/nuxt"],
  nitro: { output: { dir: baseline ? ".output-baseline" : ".output" } },
});
