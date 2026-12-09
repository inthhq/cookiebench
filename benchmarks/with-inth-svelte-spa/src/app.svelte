<script lang="ts">
  import { backendUrl } from "@cookiebench/fixture-support/backend";
  import {
    inthCategories,
    inthWorkload,
  } from "@cookiebench/fixture-support/workload";
  import { pageHTML } from "@cookiebench/fixture-support/page";
  import { ConsentBanner, InthProvider, hosted } from "@inth/svelte";

  import Probe from "./probe.svelte";

  const scripts = inthWorkload();
</script>

<InthProvider
  consentCategories={[...inthCategories]}
  mode={hosted()}
  projectUrl={backendUrl}
  {scripts}
>
  <div>{@html pageHTML}</div>
  <Probe />
  <ConsentBanner />
</InthProvider>
