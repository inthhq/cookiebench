import { backendUrl } from "@cookiebench/fixture-support/backend";
import { inthCategories } from "@cookiebench/fixture-support/workload";
import { hosted, inth } from "@inth/vue";
import { createApp } from "vue";

import App from "./app.vue";

createApp(App)
  .use(inth, {
    consentCategories: [...inthCategories],
    mode: hosted(),
    projectUrl: backendUrl,
  })
  .mount("#app");
