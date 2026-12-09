import { initializeBridge, updateBridge } from "@cookiebench/fixture-support";
import { backendUrl } from "@cookiebench/fixture-support/backend";
import {
  fromInthSnapshot,
  inthCategories,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import {
  ConsentBanner,
  InthProvider,
  hosted,
  useSaveConsents,
  useScriptLoader,
  useSetActiveUI,
  useSnapshot,
} from "@inth/react";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { Page } from "./page.tsx";

initializeBridge();
function Probe() {
  const snapshot = useSnapshot();
  const setActiveUI = useSetActiveUI();
  const saveConsents = useSaveConsents();
  const [scripts] = useState(inthWorkload);
  useScriptLoader(scripts);
  useEffect(() => {
    updateBridge(fromInthSnapshot(snapshot));
  }, [snapshot]);
  return (
    <div>
      <button
        id="reopen-preferences"
        type="button"
        onClick={() => setActiveUI("dialog")}
      >
        Privacy preferences
      </button>
      <button
        id="withdraw-consent"
        type="button"
        onClick={() => {
          void saveConsents("none");
        }}
      >
        Withdraw optional consent
      </button>
    </div>
  );
}
const root = document.querySelector("#root");
if (!root) {
  throw new Error("Fixture root was not rendered.");
}
createRoot(root).render(
  <InthProvider
    options={{
      consentCategories: [...inthCategories],
      mode: hosted(),
      projectUrl: backendUrl,
    }}
  >
    <Page />
    <Probe />
    <ConsentBanner />
  </InthProvider>
);
