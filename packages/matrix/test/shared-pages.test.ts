import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, it } from "vitest";

import { workspaceRoot } from "../src/index.ts";

// On frameworks with both a c15t and an Inth app, vendors are measured on
// one app's baseline and Inth on the other's. These files make up that
// no-CMP page, so the two copies must stay the same. The two Astro Inth apps
// share their consent page the same way.
const shared: readonly [string, string, readonly string[]][] = [
  [
    "with-c15t-react",
    "with-inth-react",
    ["baseline.html", "src/baseline.tsx", "src/page.tsx"],
  ],
  [
    "with-c15t-nextjs",
    "with-inth-nextjs",
    ["app/baseline/page.tsx", "app/layout.tsx", "app/interaction.tsx"],
  ],
  [
    "with-c15t-tanstack-start",
    "with-inth-tanstack-start",
    ["src/routes/baseline.tsx", "src/router.tsx", "server.mjs"],
  ],
  ["with-c15t-nuxt", "with-inth-nuxt", ["app/app.vue"]],
  ["with-c15t-script", "with-inth-script", ["baseline.html"]],
  [
    "with-inth-astro",
    "with-inth-astro-static",
    ["src/pages/index.astro", "src/inth.client.ts"],
  ],
];

const read = (app: string, file: string) =>
  readFileSync(path.join(workspaceRoot, "benchmarks", app, file), "utf-8");

it.each(
  shared.flatMap(([a, b, files]) =>
    files.map((file) => [`${a} and ${b}: ${file}`, a, b, file] as const)
  )
)("%s stays the same in both apps", (_label, a, b, file) => {
  expect(read(b, file)).toBe(read(a, file));
});
