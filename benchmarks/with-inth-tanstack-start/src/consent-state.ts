import { createConsentStateHandler } from "@inth/tanstack-start/server";
import { createServerFn } from "@tanstack/react-start";

export const getConsentState = createServerFn({ method: "GET" }).handler(
  createConsentStateHandler({
    consentCategories: ["necessary", "analytics", "marketing"],
    projectUrl: "https://benchmarks-inth.inth.app",
  })
);
