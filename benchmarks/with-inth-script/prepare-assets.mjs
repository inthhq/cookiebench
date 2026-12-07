import { copyFile, mkdir } from "node:fs/promises";

await mkdir(new URL("public/vendor", import.meta.url), { recursive: true });
for (const file of ["inth.js", "inth.session.js", "inth.manifests.js"]) {
  await copyFile(
    new URL(import.meta.resolve(`@inth/sdk/${file}`)),
    new URL(`public/vendor/${file}`, import.meta.url)
  );
}
