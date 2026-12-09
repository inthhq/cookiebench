<script setup lang="ts">
import {
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "@cookiebench/fixture-support";
import { pageCSS, pageHTML } from "@cookiebench/fixture-support/page";
import {
  fromInthSnapshot,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import { onMounted, ref, watch } from "vue";

import {
  useConsentKernel,
  useConsentSnapshot,
  useHead,
  useScriptLoader,
} from "#imports";

useHead({ style: [{ innerHTML: pageCSS }] });

const kernel = useConsentKernel();
const snapshot = useConsentSnapshot();
const scripts = ref<ReturnType<typeof inthWorkload>>([]);
useScriptLoader(scripts);

onMounted(() => {
  installPageInteraction();
  initializeBridge();
  scripts.value = inthWorkload();
  updateBridge(fromInthSnapshot(snapshot.value));
});
watch(snapshot, (value) => {
  if (import.meta.client) {
    updateBridge(fromInthSnapshot(value));
  }
});
</script>
<template>
  <div v-html="pageHTML"></div>
  <button
    id="reopen-preferences"
    type="button"
    @click="kernel.set.activeUI('dialog')"
  >
    Privacy settings
  </button>
  <button
    id="withdraw-consent"
    type="button"
    @click="kernel.commands.save('none')"
  >
    Withdraw optional consent
  </button>
  <InthProvider />
</template>
