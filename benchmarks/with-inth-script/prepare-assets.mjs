import { copyFile, mkdir, readdir } from "node:fs/promises";

// inth.js loads its other parts, such as the banner container and the
// consent engine, from its own folder, so the page serves every script the
// SDK ships beside it.
const dist = new URL(".", import.meta.resolve("@inth/sdk/inth.js"));
const vendor = new URL("public/vendor/", import.meta.url);
await mkdir(vendor, { recursive: true });
const files = await readdir(dist);
const scripts = files.filter((file) => /^inth(?:\.[a-z]+)?\.js$/u.test(file));
await Promise.all(
  scripts.map((file) => copyFile(new URL(file, dist), new URL(file, vendor)))
);
