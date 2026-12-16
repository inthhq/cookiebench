import {
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "@cookiebench/fixture-support";
import { backendUrl } from "@cookiebench/fixture-support/backend";
import {
  fromInthSnapshot,
  inthCategories,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import type { ConsentClient, ScriptTagClientOptions } from "@inth/sdk";

declare global {
  interface Window {
    inth: Pick<
      ConsentClient,
      "getSnapshot" | "subscribe" | "openDialog" | "rejectAll"
    > & { init: (options: ScriptTagClientOptions) => void };
  }
}

function bridgeSnapshot(snapshot: ReturnType<ConsentClient["getSnapshot"]>) {
  updateBridge(fromInthSnapshot(snapshot));
}

installPageInteraction();
initializeBridge();
// The script global can publish snapshots before the full client loads.
const client = window.inth;
client.init({
  consentCategories: [...inthCategories],
  mode: "hosted",
  projectUrl: backendUrl,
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
