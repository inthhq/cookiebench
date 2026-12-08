import { mount } from "svelte";

import Baseline from "./baseline.svelte";

const target = document.querySelector("#app");
if (!target) {
  throw new Error("Fixture root was not rendered.");
}
mount(Baseline, { target });
