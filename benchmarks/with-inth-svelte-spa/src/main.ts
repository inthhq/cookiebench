import { mount } from "svelte";

import App from "./app.svelte";

const target = document.querySelector("#app");
if (!target) {
  throw new Error("Fixture root was not rendered.");
}
mount(App, { target });
