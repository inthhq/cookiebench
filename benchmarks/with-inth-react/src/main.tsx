import {
  controlledScript,
  initializeBridge,
  updateBridge,
} from "@cookiebench/fixture-support";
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

initializeBridge();
function Probe() {
  const snapshot = useSnapshot();
  const setActiveUI = useSetActiveUI();
  const saveConsents = useSaveConsents();
  const [scripts] = useState(() =>
    Array.from(
      {
        length: Number(new URL(location.href).searchParams.get("scripts") ?? 2),
      },
      (_, index) => {
        const measurement = index % 2 === 0;
        return {
          category: measurement
            ? ("analytics" as const)
            : ("marketing" as const),
          id: `script-${index}`,
          src: controlledScript(
            `script-${index}`,
            measurement ? "measurement" : "marketing"
          ),
        };
      }
    )
  );
  useScriptLoader(scripts);
  useEffect(() => {
    updateBridge({
      effectivePermissions: pick(snapshot.effectivePermissions),
      explicitChoice: snapshot.explicitChoice && {
        categories: pick(snapshot.explicitChoice.categories),
      },
      resolution: snapshot.resolution,
    });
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
      consentCategories: ["necessary", "analytics", "marketing"],
      mode: hosted(),
      projectUrl: "https://benchmarks-inth.inth.app",
    }}
  >
    <Page />
    <Probe />
    <ConsentBanner />
  </InthProvider>
);
