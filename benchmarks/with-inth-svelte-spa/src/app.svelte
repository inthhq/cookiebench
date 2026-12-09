<script lang="ts">
  import { inthWorkload } from "@cookiebench/fixture-support/workload";
  import { pageHTML } from "@cookiebench/fixture-support/page";
  import { ConsentBanner, InthProvider, hosted } from "@inth/svelte";

  import Probe from "./probe.svelte";

  const scripts = inthWorkload();
</script>

<InthProvider
  consentCategories={["necessary", "analytics", "marketing"]}
  mode={hosted()}
  projectUrl="https://benchmarks-inth.inth.app"
  {scripts}
>
  <div>{@html pageHTML}</div>
  <Probe />
  <ConsentBanner />
</InthProvider>
