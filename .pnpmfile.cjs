// While `pnpm sdk pack` has put SDK tarballs in vendor/tarballs, every
// dependency on those packages installs from the tarballs instead of npm.
// packages/matrix/src/tarballs.ts writes and reads the same manifest.
const { existsSync, readFileSync } = require("node:fs");
const path = require("node:path");

const directory = path.join(__dirname, "vendor/tarballs");
const manifest = path.join(directory, "manifest.json");
const tarballs = existsSync(manifest)
  ? JSON.parse(readFileSync(manifest, "utf-8"))
  : {};

module.exports = {
  hooks: {
    readPackage(pkg) {
      for (const field of ["dependencies", "optionalDependencies"]) {
        for (const name of Object.keys(pkg[field] ?? {})) {
          if (tarballs[name]) {
            pkg[field][name] = `file:${path.join(directory, tarballs[name])}`;
          }
        }
      }
      return pkg;
    },
  },
};
