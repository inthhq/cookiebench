import { backendUrl } from "@cookiebench/fixture-support/backend";
import { inthCategories } from "@cookiebench/fixture-support/workload";
import { inthHandle } from "@inth/svelte/kit";

export const handle = inthHandle({
  consentCategories: [...inthCategories],
  projectUrl: backendUrl,
});
