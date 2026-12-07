import type { InthClientOptionsExtension } from "@inth/astro";
import {
  controlledScript,
  initializeBridge,
} from "@cookiebench/fixture-support";

if (typeof window !== "undefined") {
  initializeBridge();
}

const count =
  typeof location === "undefined"
    ? 2
    : Number(new URL(location.href).searchParams.get("scripts") ?? 2);

const scripts = Array.from({ length: count }, (_, index) => {
  const measurement = index % 2 === 0;
  return {
    category: measurement ? ("analytics" as const) : ("marketing" as const),
    id: `script-${index}`,
    src:
      typeof location === "undefined"
        ? `/controlled/script?id=script-${index}`
        : controlledScript(
            `script-${index}`,
            measurement ? "measurement" : "marketing"
          ),
  };
});

export default {
  scripts,
} satisfies InthClientOptionsExtension;
