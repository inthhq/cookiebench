<script lang="ts">
  import { installPageInteraction } from "@cookiebench/fixture-support";
  import { pageCSS, pageHTML } from "@cookiebench/fixture-support/page";
  import { onMount } from "svelte";

  onMount(installPageInteraction);
</script>

<svelte:head>
  {@html `<style>${pageCSS}</style>`}
</svelte:head>

<div>{@html pageHTML}</div>
