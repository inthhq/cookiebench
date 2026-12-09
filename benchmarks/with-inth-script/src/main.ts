import {
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "@cookiebench/fixture-support";
import {
  fromInthSnapshot,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import type { ConsentClient, ScriptTagClientOptions } from "@inth/sdk";

declare global {
  interface Window {
    inth: { init: (options: ScriptTagClientOptions) => ConsentClient };
  }
}

function bridgeSnapshot(snapshot: ReturnType<ConsentClient["getSnapshot"]>) {
  updateBridge(fromInthSnapshot(snapshot));
}

installPageInteraction();
initializeBridge();
const client = window.inth.init({
  consentCategories: ["necessary", "analytics", "marketing"],
  mode: "hosted",
  projectUrl: "https://benchmarks-inth.inth.app",
  scripts: inthWorkload(),
});
client.subscribe(bridgeSnapshot);
bridgeSnapshot(client.getSnapshot());
document
  .querySelector("#reopen-preferences")
  ?.addEventListener("click", () => client.openDialog());
document.querySelector("#withdraw-consent")?.addEventListener("click", () => {
  client.rejectAll();
});
