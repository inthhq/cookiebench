<script lang="ts">
  import {
    initializeBridge,
    installPageInteraction,
    updateBridge,
  } from "@cookiebench/fixture-support";
  import { getConsentStore, getSnapshot } from "@inth/svelte";
  import { onMount } from "svelte";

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
  const consent = getConsentStore();
  const snapshot = $derived(getSnapshot());

  onMount(installPageInteraction);

  $effect(() => {
    updateBridge({
      effectivePermissions: pick(snapshot.effectivePermissions),
      explicitChoice: snapshot.explicitChoice && {
        categories: pick(snapshot.explicitChoice.categories),
      },
      resolution: snapshot.resolution,
    });
  });
</script>

<button
  id="reopen-preferences"
  type="button"
  onclick={() => consent.setActiveUI("dialog")}
>
  Privacy preferences
</button>
<button
  id="withdraw-consent"
  type="button"
  onclick={() => {
    void consent.saveConsents("necessary");
  }}
>
  Withdraw optional consent
</button>
