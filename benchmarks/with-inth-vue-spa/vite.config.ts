import { pageCSS } from "@cookiebench/fixture-support/page";
import { consentManifest } from "@inth/vue/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

const pageStyle = (): Plugin => ({
  name: "cookiebench-page-style",
  transformIndexHtml: () => [
    { children: pageCSS, injectTo: "head", tag: "style" },
  ],
});

export default defineConfig({
  build: {
    rolldownOptions: {
      input: { baseline: "baseline.html", cmp: "index.html" },
    },
  },
  plugins: [
    vue(),
    pageStyle(),
    consentManifest({ projectUrl: "https://benchmarks-inth.inth.app" }),
  ],
});
