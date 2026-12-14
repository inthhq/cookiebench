"use client";
import { initializeBridge, updateBridge } from "@cookiebench/fixture-support";
import { controlledWorkload } from "@cookiebench/fixture-support/workload";
import {
  ConsentBanner,
  ConsentDialog,
  ConsentRoot,
  useSnapshot,
  useSetActiveUI,
  useSaveConsents,
  useScriptLoader,
} from "c15t/next";
import type { ConsentRootProps } from "c15t/next";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { Interaction } from "./interaction.tsx";

function Probe() {
  const snapshot = useSnapshot();
  const setActiveUI = useSetActiveUI();
  const saveConsents = useSaveConsents();
  const [scripts, setScripts] = useState<ReturnType<typeof controlledWorkload>>(
    []
  );
  useEffect(() => {
    initializeBridge();
    setScripts(controlledWorkload());
  }, []);
  useScriptLoader(scripts);
  useEffect(() => {
    updateBridge(snapshot);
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
export function ConsentFixture({
  children,
  state,
}: {
  children: ReactNode;
  state: ConsentRootProps["state"];
}) {
  return (
    <ConsentRoot
      options={{ consentCategories: ["necessary", "measurement", "marketing"] }}
      state={state}
    >
      {children}
      <Interaction />
      <Probe />
      <ConsentBanner />
      <ConsentDialog />
    </ConsentRoot>
  );
}
