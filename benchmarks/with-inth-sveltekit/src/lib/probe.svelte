<script lang="ts">
  import {
    initializeBridge,
    installPageInteraction,
    updateBridge,
  } from "@cookiebench/fixture-support";
  import { fromInthSnapshot } from "@cookiebench/fixture-support/workload";
  import { getConsentStore, getSnapshot } from "@inth/svelte";
  import { onMount } from "svelte";

  const consent = getConsentStore();
  const snapshot = $derived(getSnapshot());

  onMount(() => {
    initializeBridge();
    installPageInteraction();
  });

  $effect(() => {
    updateBridge(fromInthSnapshot(snapshot));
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
