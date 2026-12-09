import type { C15tClientOptionsExtension } from "@c15t/astro";
import { initializeBridge } from "@cookiebench/fixture-support";
import { controlledWorkload } from "@cookiebench/fixture-support/workload";

initializeBridge();
export default {
  scripts: controlledWorkload(),
} satisfies C15tClientOptionsExtension;
