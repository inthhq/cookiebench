import { defineConsentConfig } from "@inth/nextjs";

export const projectUrl = "https://benchmarks-inth.inth.app";

export default defineConsentConfig({
  options: {
    consentCategories: ["necessary", "analytics", "marketing"],
  },
  projectUrl,
});
