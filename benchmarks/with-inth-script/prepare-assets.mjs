import { copyFile, mkdir } from "node:fs/promises";

await mkdir(new URL("public/vendor", import.meta.url), { recursive: true });
await Promise.all(
  ["inth.js", "inth.session.js", "inth.manifests.js"].map((file) =>
    copyFile(
      new URL(import.meta.resolve(`@inth/sdk/${file}`)),
      new URL(`public/vendor/${file}`, import.meta.url)
    )
  )
);
