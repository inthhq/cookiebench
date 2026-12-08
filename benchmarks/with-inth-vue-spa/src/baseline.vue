<script setup lang="ts">
import { installPageInteraction } from "@cookiebench/fixture-support";
import { pageHTML } from "@cookiebench/fixture-support/page";
import { onMounted } from "vue";

onMounted(installPageInteraction);
</script>
<template>
  <div v-html="pageHTML"></div>
</template>
