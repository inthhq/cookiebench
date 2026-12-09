import {
  decodeNetworkCoverage,
  decodeNetworkRequests,
} from "@cookiebench/schema";
import type { FixtureConfig, Sample } from "@cookiebench/schema";
import { Option } from "effect";

function completeCoverage(sample: Pick<Sample, "diagnostics">): boolean {
  const decoded = decodeNetworkCoverage(
    sample.diagnostics?.networkCoverage
  );
  return (
    Option.isSome(decoded) &&
    decoded.value.complete &&
    decoded.value.reasons.length === 0
  );
}

function identity(sample: Pick<Sample, "diagnostics">): string | undefined {
  const decoded = decodeNetworkRequests(sample.diagnostics?.requests);
  if (Option.isNone(decoded)) {
    return undefined;
  }
  const relevant = decoded.value.filter(
    (row) =>
      row.party === "third-party" &&
      (["Script", "Stylesheet"].includes(row.resourceType) ||
        /javascript|json|css/iu.test(row.responseContentType ?? ""))
  );
  if (
    !relevant.length ||
    relevant.some(
      (row) =>
        !row.finished ||
        row.failed ||
        row.bodyDigestUnavailable ||
        !row.decodedBodySha256
    )
  ) {
    return undefined;
  }
  return JSON.stringify(
    [
      ...new Set(
        relevant.map((row) =>
          JSON.stringify([
            row.url,
            row.decodedBodySha256,
            row.bodyDigestEncoding ?? "legacy-unspecified",
          ])
        )
      ),
    ].toSorted()
  );
}

/** Dated captured response identity, with explicit collection coverage and no refetching. */
export function artifactEligibility(
  fixture: Pick<FixtureConfig, "artifactPolicy">,
  samples: readonly Pick<Sample, "diagnostics">[]
): string[] {
  if (fixture.artifactPolicy !== "mutable-network") {
    return [];
  }
  const identities = samples.map(identity);
  const reasons: string[] = [];
  if (samples.some((sample) => !completeCoverage(sample))) {
    reasons.push(
      "Remote artifact identity covers captured page-target response bodies only; network coverage is missing or incomplete, so unseen frame or worker assets cannot be qualified."
    );
  }
  if (!identities.length || identities.includes(undefined)) {
    reasons.push(
      "Measured remote script/style/config response identity is missing or incomplete in one or more attempts."
    );
  }
  if (new Set(identities.filter((item) => item !== undefined)).size > 1) {
    reasons.push(
      "Observed remote script/style/config URL or decoded-body digest changed within this comparison cell; artifact identity remains provisional."
    );
  }
  return reasons;
}
