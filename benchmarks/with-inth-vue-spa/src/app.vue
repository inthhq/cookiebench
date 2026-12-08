<script setup lang="ts">
import {
  controlledScript,
  initializeBridge,
  installPageInteraction,
  updateBridge,
} from "@cookiebench/fixture-support";
import { pageHTML } from "@cookiebench/fixture-support/page";
import {
  InthProvider,
  useConsentKernel,
  useConsentSnapshot,
  useScriptLoader,
} from "@inth/vue";
import { onMounted, ref, watch } from "vue";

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
const kernel = useConsentKernel();
const snapshot = useConsentSnapshot();
const scripts = ref<
  { id: string; category: "analytics" | "marketing"; src: string }[]
>([]);
useScriptLoader(scripts);

watch(
  snapshot,
  (value) => {
    updateBridge({
      effectivePermissions: pick(value.effectivePermissions),
      explicitChoice: value.explicitChoice && {
        categories: pick(value.explicitChoice.categories),
      },
      resolution: value.resolution,
    });
  },
  { immediate: true }
);

onMounted(() => {
  installPageInteraction();
  const count = Number(new URL(location.href).searchParams.get("scripts") ?? 2);
  scripts.value = Array.from({ length: count }, (_, index) => {
    const measurement = index % 2 === 0;
    return {
      category: measurement ? "analytics" : "marketing",
      id: `script-${index}`,
      src: controlledScript(
        `script-${index}`,
        measurement ? "measurement" : "marketing"
      ),
    };
  });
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
