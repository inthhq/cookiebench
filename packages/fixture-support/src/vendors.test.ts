import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import * as competitor from "./competitor.ts";
import { vendors } from "./products.ts";

// The registry records what each vendor's arm loads; competitor.ts is what
// loads it. Both are written by hand, so these checks keep them in step.
const installCode = readFileSync(
  new URL("competitor.ts", import.meta.url),
  "utf-8"
);

it.each(Object.entries(vendors))(
  "%s records the script its install code loads",
  (_name, vendor) => {
    const { origin, pathname } = new URL(vendor.sourceUrl);
    expect(installCode).toContain(`${origin}${pathname}`);
  }
);

it.each(Object.entries(vendors))(
  "%s names an install function competitor.ts exports",
  (_name, vendor) => {
    expect(
      typeof (competitor as Record<string, unknown>)[vendor.placement.exported]
    ).toBe("function");
  }
);
