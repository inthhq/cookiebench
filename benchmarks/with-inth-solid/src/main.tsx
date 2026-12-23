import { initializeBridge, updateBridge } from "@cookiebench/fixture-support";
import { backendUrl } from "@cookiebench/fixture-support/backend";
import {
  fromInthSnapshot,
  inthCategories,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import {
  ConsentBanner,
  hosted,
  InthProvider,
  useSaveConsents,
  useSetActiveUI,
  useSnapshot,
} from "@inth/solid";
import { createEffect } from "solid-js";

import { mount, Page } from "./page.tsx";

function Probe() {
  const snapshot = useSnapshot();
  const setActiveUI = useSetActiveUI();
  const saveConsents = useSaveConsents();
  createEffect(snapshot, (value) => updateBridge(fromInthSnapshot(value)));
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

initializeBridge();
mount(() => (
  <InthProvider
    options={{
      consentCategories: [...inthCategories],
      mode: hosted(),
      projectUrl: backendUrl,
      scripts: inthWorkload(),
    }}
  >
    <Page />
    <Probe />
    <ConsentBanner />
  </InthProvider>
));
