import { consentLoaderOptions } from "@inth/tanstack-start/server";
import { createFileRoute } from "@tanstack/react-router";

import { ConsentPage } from "../consent";
import { getConsentState } from "../consent-state";

function IndexPage() {
  const state = Route.useLoaderData();
  return <ConsentPage state={state} />;
}
export const Route = createFileRoute("/")({
  ...consentLoaderOptions,
  component: IndexPage,
  loader: () => getConsentState(),
});
