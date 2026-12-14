import { Schema } from "effect";

/**
 * Parts of `Sample.diagnostics` that analysis reads. The runner writes them;
 * `Sample` itself keeps diagnostics as an open record, so each part decodes on
 * its own and a malformed part leaves the others readable.
 */

export const LcpAttribution = Schema.Struct({
  id: Schema.optionalKey(Schema.String),
  role: Schema.Literals(["content", "banner", "other", "unavailable"]),
  size: Schema.Number,
  tag: Schema.optionalKey(Schema.String),
  url: Schema.optionalKey(Schema.String),
});
export type LcpAttribution = typeof LcpAttribution.Type;

/** `diagnostics.observations`: the runner's LCP attribution and the web-vitals LCP entries. */
export const decodeLcpObservations = Schema.decodeUnknownOption(
  Schema.Struct({
    observations: Schema.Struct({
      lcpAttribution: Schema.optionalKey(LcpAttribution),
      vitals: Schema.Struct({
        LCP: Schema.Struct({
          entries: Schema.Array(
            Schema.Struct({
              element: Schema.optionalKey(
                Schema.Struct({
                  id: Schema.optionalKey(Schema.String),
                  tag: Schema.optionalKey(Schema.String),
                })
              ),
              id: Schema.optionalKey(Schema.String),
              size: Schema.optionalKey(Schema.Number),
              url: Schema.optionalKey(Schema.String),
            })
          ),
        }),
      }),
    }),
  })
);

export const NetworkCoverage = Schema.Struct({
  complete: Schema.Boolean,
  reasons: Schema.Array(Schema.String),
  // page-tree adds auto-attached frame and worker targets to the page target.
  scope: Schema.Literals(["page-target", "page-tree"]),
});
export type NetworkCoverage = typeof NetworkCoverage.Type;
/** `diagnostics.networkCoverage`. */
export const decodeNetworkCoverage =
  Schema.decodeUnknownOption(NetworkCoverage);

/** `diagnostics.requests`, limited to the fields that establish response identity. */
export const decodeNetworkRequests = Schema.decodeUnknownOption(
  Schema.Array(
    Schema.Struct({
      bodyDigestEncoding: Schema.optionalKey(
        Schema.Literals(["base64-bytes", "utf8-text", "empty-body"])
      ),
      bodyDigestUnavailable: Schema.optionalKey(Schema.String),
      decodedBodySha256: Schema.optionalKey(
        Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/u))
      ),
      failed: Schema.optionalKey(Schema.String),
      finished: Schema.Boolean,
      party: Schema.String,
      resourceType: Schema.String,
      responseContentType: Schema.optionalKey(Schema.String),
      url: Schema.String,
    })
  )
);

const ChecksCompleted = Schema.Struct({
  correctnessChecksCompleted: Schema.optionalKey(Schema.Boolean),
});
const FollowupProbe = Schema.Struct({
  diagnostics: Schema.optionalKey(ChecksCompleted),
});
/**
 * `diagnostics.correctnessChecksCompleted`, and the same flag on the followup
 * probe the runner nests under `diagnostics.followupProbe`.
 */
export const decodeCorrectnessEvidence = Schema.decodeUnknownOption(
  Schema.Struct({
    ...ChecksCompleted.fields,
    followupProbe: Schema.optionalKey(FollowupProbe),
  })
);
