<script lang="ts">
  import { pageCSS } from "@cookiebench/fixture-support/page";
  import {
    inthCategories,
    inthWorkload,
  } from "@cookiebench/fixture-support/workload";
  import { ConsentBanner } from "@inth/svelte";
  import { InthProvider } from "@inth/svelte/kit";

  import { page } from "$app/state";
  import Probe from "#lib/probe.svelte";

  let { children, data } = $props();

  // From the request URL, so the server render declares the same scripts as
  // the browser.
  const scripts = inthWorkload(page.url);
</script>

<svelte:head>
  {@html `<style>${pageCSS}</style>`}
</svelte:head>

<InthProvider
  consentCategories={[...inthCategories]}
  state={data.consent}
  {scripts}
>
  {@render children()}
  <Probe />
  <ConsentBanner />
</InthProvider>
