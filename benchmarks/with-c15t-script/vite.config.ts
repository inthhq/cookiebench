import { staticPage } from "@cookiebench/fixture-support/vite";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        baseline: "baseline.html",
        cmp: "index.html",
        cookieyes: "cookieyes.html",
        headless: "headless.html",
      },
    },
  },
  plugins: [staticPage()],
});
