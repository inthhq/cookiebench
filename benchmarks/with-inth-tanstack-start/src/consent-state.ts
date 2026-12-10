import { backendUrl } from "@cookiebench/fixture-support/backend";
import { inthCategories } from "@cookiebench/fixture-support/workload";
import { createConsentStateHandler } from "@inth/tanstack-start/server";
import { createServerFn } from "@tanstack/react-start";

export const getConsentState = createServerFn({ method: "GET" }).handler(
  createConsentStateHandler({
    consentCategories: [...inthCategories],
    projectUrl: backendUrl,
  })
);
