import { backendUrl } from "@cookiebench/fixture-support/backend";
import { inthCategories } from "@cookiebench/fixture-support/workload";
import { defineConsentConfig } from "@inth/nextjs";

export default defineConsentConfig({
  options: {
    consentCategories: [...inthCategories],
  },
  projectUrl: backendUrl,
});
