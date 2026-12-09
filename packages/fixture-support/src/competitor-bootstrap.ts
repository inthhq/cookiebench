import { buildSync } from "esbuild";

import { vendors } from "./products.ts";
import type { Vendor } from "./products.ts";

export type CompetitorInjection = ReturnType<typeof competitorBootstrap>;

export function isVendor(name: string): name is Vendor {
  return Object.hasOwn(vendors, name);
}

/**
 * The vendor's install code as one inline script, placed where the vendor's
 * own snippet goes. With `afterHydration`, the script still sits in the
 * document but installs once the page has hydrated.
 */
export function competitorBootstrap(
  name: Vendor,
  { afterHydration = false } = {}
) {
  const { placement } = vendors[name];
  const result = buildSync({
    bundle: true,
    format: "iife",
    legalComments: "none",
    minify: true,
    platform: "browser",
    stdin: {
      contents: afterHydration
        ? `import { ${placement.exported} } from './competitor.ts'; import { afterHydration } from './hydration.ts'; afterHydration(${placement.exported});`
        : `import { ${placement.exported} } from './competitor.ts'; ${placement.exported}();`,
      loader: "ts",
      resolveDir: import.meta.dirname,
      sourcefile: `cookiebench-${name}-bootstrap.ts`,
    },
    target: "es2022",
    write: false,
  });
  const source = result.outputFiles[0]?.text;
  if (!source) {
    throw new Error(`Empty ${name} bootstrap`);
  }
  return {
    afterHydration,
    html: `<script data-cookiebench-bootstrap="${name}"${afterHydration ? ' data-cookiebench-timing="after-hydration"' : ""}>${source.replaceAll("</script", "<\\/script")}</script>`,
    marker: placement.marker,
    side: placement.side,
  };
}
