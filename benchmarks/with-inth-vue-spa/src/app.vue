<script setup lang="ts">
import {
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "@cookiebench/fixture-support";
import { pageHTML } from "@cookiebench/fixture-support/page";
import {
  fromInthSnapshot,
  inthWorkload,
} from "@cookiebench/fixture-support/workload";
import {
  InthProvider,
  useConsentKernel,
  useConsentSnapshot,
  useScriptLoader,
} from "@inth/vue";
import { onMounted, ref, watch } from "vue";

initializeBridge();
const kernel = useConsentKernel();
const snapshot = useConsentSnapshot();
const scripts = ref<ReturnType<typeof inthWorkload>>([]);
useScriptLoader(scripts);

watch(snapshot, (value) => updateBridge(fromInthSnapshot(value)), {
  immediate: true,
});

onMounted(() => {
  installPageInteraction();
  scripts.value = inthWorkload();
});
</script>
<template>
  <div v-html="pageHTML"></div>
  <button
    id="reopen-preferences"
    type="button"
    @click="kernel.set.activeUI('dialog')"
  >
    Privacy preferences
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
