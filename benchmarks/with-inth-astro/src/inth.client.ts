import { initializeBridge } from "@cookiebench/fixture-support";
import { inthWorkload } from "@cookiebench/fixture-support/workload";
import type { InthClientOptionsExtension } from "@inth/astro";

if (typeof window !== "undefined") {
  initializeBridge();
}

// The server evaluates this module once, without a page URL, to learn the
// declared categories. It gets the default workload with bare script URLs.
const scripts =
  typeof location === "undefined"
    ? inthWorkload(new URL("http://server/")).map((script) => ({
        ...script,
        src: `/controlled/script?id=${script.id}`,
      }))
    : inthWorkload();

export default {
  scripts,
} satisfies InthClientOptionsExtension;
