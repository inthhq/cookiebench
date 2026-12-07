"use client";
import {
  controlledScript,
  initializeBridge,
  updateBridge,
} from "@cookiebench/fixture-support";
import {
  useSaveConsents,
  useScriptLoader,
  useSetActiveUI,
  useSnapshot,
} from "@inth/nextjs";
import { useEffect, useState } from "react";

// CookieBench names its workload categories `measurement` and `marketing`;
// the SDK calls the first one `analytics`. The Inth testing policy also offers
// `functionality`. The bridge reports the two workload categories only, under
// CookieBench's names, as the c15t fixture's `consentCategories` does.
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

export function Probe() {
  const snapshot = useSnapshot();
  const setActiveUI = useSetActiveUI();
  const saveConsents = useSaveConsents();
  const [scripts, setScripts] = useState<
    { id: string; category: "analytics" | "marketing"; src: string }[]
  >([]);
  useEffect(() => {
    initializeBridge();
    const count = Number(
      new URL(location.href).searchParams.get("scripts") ?? 2
    );
    setScripts(
      Array.from({ length: count }, (_, index) => {
        const measurement = index % 2 === 0;
        return {
          category: measurement ? "analytics" : "marketing",
          id: `script-${index}`,
          src: controlledScript(
            `script-${index}`,
            measurement ? "measurement" : "marketing"
          ),
        };
      })
    );
  }, []);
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
