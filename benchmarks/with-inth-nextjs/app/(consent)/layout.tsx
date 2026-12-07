import { ConsentBanner, InthProvider } from "@inth/nextjs";
import { resolveConsent } from "@inth/nextjs/server";
import type { ReactNode } from "react";

import { Interaction } from "../interaction.tsx";
import { Probe } from "../probe.tsx";

// The Next.js quickstart: not awaited, so the page renders while consent
// resolves and the banner streams in a later chunk of the same response.
export default function ConsentLayout({ children }: { children: ReactNode }) {
  return (
    <InthProvider state={resolveConsent()}>
      {children}
      <Interaction />
      <Probe />
      <ConsentBanner />
    </InthProvider>
  );
}
