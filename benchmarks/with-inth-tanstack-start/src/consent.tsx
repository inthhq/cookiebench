import { initializeBridge, updateBridge } from "@cookiebench/fixture-support";
import {
  fromInthSnapshot,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import {
  ConsentBanner,
  InthProvider,
  useSaveConsents,
  useScriptLoader,
  useSetActiveUI,
  useSnapshot,
} from "@inth/tanstack-start";
import type { InthProviderProps } from "@inth/tanstack-start";
import { useEffect, useState } from "react";

import { Page } from "./page";

function Probe() {
  const snapshot = useSnapshot();
  const setActiveUI = useSetActiveUI();
  const saveConsents = useSaveConsents();
  const [scripts, setScripts] = useState<ReturnType<typeof inthWorkload>>([]);
  useEffect(() => {
    initializeBridge();
    setScripts(inthWorkload());
  }, []);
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

export function ConsentPage({ state }: { state: InthProviderProps["state"] }) {
  return (
    <InthProvider
      options={{ consentCategories: ["necessary", "analytics", "marketing"] }}
      state={state}
    >
      <Page />
      <Probe />
      <ConsentBanner />
    </InthProvider>
  );
}
