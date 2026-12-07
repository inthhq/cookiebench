<script setup lang="ts">
import { installPageInteraction } from "@cookiebench/fixture-support";
import { pageCSS, pageHTML } from "@cookiebench/fixture-support/page";
import { onMounted } from "vue";

import { useHead } from "#imports";

useHead({ style: [{ innerHTML: pageCSS }] });

onMounted(installPageInteraction);
</script>
<template>
  <div v-html="pageHTML"></div>
</template>
