import { readFileSync, writeFileSync } from "node:fs";

import { pageCSS } from "@cookiebench/fixture-support/page";

for (const file of ["dist/index.html", "dist/baseline.html"]) {
  const html = readFileSync(file, "utf-8");
  writeFileSync(
    file,
    html.replace("</head>", `<style>${pageCSS}</style></head>`)
  );
}
