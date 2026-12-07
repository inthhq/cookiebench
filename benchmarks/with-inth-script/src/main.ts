import {
  controlledScript,
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "@cookiebench/fixture-support";
import type { ConsentClient, ScriptTagClientOptions } from "@inth/sdk";

declare global {
  interface Window {
    inth: { init: (options: ScriptTagClientOptions) => ConsentClient };
  }
}

const workload = new Map([
  ["analytics", "measurement"],
  ["marketing", "marketing"],
]);
function pick<T>(record: Readonly<Record<string, T>>): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).flatMap(([category, value]) => {
      const name = workload.get(category);
      return name ? [[name, value]] : [];
    })
  );
}
function bridgeSnapshot(snapshot: ReturnType<ConsentClient["getSnapshot"]>) {
  updateBridge({
    effectivePermissions: pick(snapshot.effectivePermissions),
    explicitChoice: snapshot.explicitChoice && {
      categories: pick(snapshot.explicitChoice.categories),
    },
    resolution: snapshot.resolution,
  });
}

installPageInteraction();
initializeBridge();
const client = window.inth.init({
  consentCategories: ["necessary", "analytics", "marketing"],
  mode: "hosted",
  projectUrl: "https://benchmarks-inth.inth.app",
  scripts: Array.from(
    { length: Number(new URL(location.href).searchParams.get("scripts") ?? 2) },
    (_, index) => {
      const measurement = index % 2 === 0;
      return {
        category: measurement ? "analytics" : "marketing",
        id: `script-${index}`,
        src: controlledScript(
          `script-${index}`,
          measurement ? "measurement" : "marketing"
        ),
      };
    }
  ),
});
client.subscribe(bridgeSnapshot);
bridgeSnapshot(client.getSnapshot());
document
  .querySelector("#reopen-preferences")
  ?.addEventListener("click", () => client.openDialog());
document
  .querySelector("#withdraw-consent")
  ?.addEventListener("click", () => {
    client.rejectAll();
  });
