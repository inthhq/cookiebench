import type { ConsentClient, ScriptTagClientOptions } from "@c15t/browser";
import { initializeBridge, updateBridge } from "@cookiebench/fixture-support";
import { backendUrl } from "@cookiebench/fixture-support/backend";
import { controlledWorkload } from "@cookiebench/fixture-support/workload";

import { requiredElement } from "./dom.ts";
import { initializePage } from "./page.ts";

declare global {
  interface Window {
    c15t: { init: (options: ScriptTagClientOptions) => ConsentClient };
  }
}
initializePage();
initializeBridge();
const client = window.c15t.init({
  backendURL: backendUrl,
  consentCategories: ["necessary", "measurement", "marketing"],
  mode: "hosted",
  scripts: controlledWorkload(),
});
client.subscribe(updateBridge);
updateBridge(client.getSnapshot());
requiredElement("#reopen-preferences").addEventListener("click", () =>
  client.openDialog()
);
requiredElement("#withdraw-consent").addEventListener("click", () => {
  void client.rejectAll();
});
