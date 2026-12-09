import { inthHandle } from "@inth/svelte/kit";

import { consentCategories, projectUrl } from "#lib/inth.ts";

export const handle = inthHandle({
  consentCategories: [...consentCategories],
  projectUrl,
});
