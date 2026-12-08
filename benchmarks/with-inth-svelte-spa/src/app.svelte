<script lang="ts">
  import { controlledScript } from "@cookiebench/fixture-support";
  import { pageHTML } from "@cookiebench/fixture-support/page";
  import { ConsentBanner, InthProvider, hosted } from "@inth/svelte";

  import Probe from "./probe.svelte";

  const count = Number(new URL(location.href).searchParams.get("scripts") ?? 2);
  const scripts = Array.from({ length: count }, (_, index) => {
    const measurement = index % 2 === 0;
    return {
      category: measurement ? ("analytics" as const) : ("marketing" as const),
      id: `script-${index}`,
      src: controlledScript(
        `script-${index}`,
        measurement ? "measurement" : "marketing"
      ),
    };
  });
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
