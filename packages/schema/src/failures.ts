/**
 * Every code the runner records in `Sample.failures`, with its class:
 *
 * - `assertion`: the page or CMP broke a consent or page requirement. The
 *   sample fails, and its correctness is failed.
 * - `incomplete`: the collector could not establish the evidence it needs.
 *   The sample is incomplete, and its correctness is unknown.
 * - `infrastructure`: the harness failed during the sample. The runner records
 *   the sample as incomplete with `diagnostics.phase` set to `infrastructure`.
 */
export const FAILURE_CODES = {
  "backend-persistence-failed": "assertion",
  "banner-missing": "assertion",
  "choice-lost-on-reload": "assertion",
  "controls-not-ready": "assertion",
  "duplicate-script-execution": "assertion",
  "first-input-failed": "assertion",
  "forbidden-frame-load": "assertion",
  "forbidden-script-execution": "assertion",
  "forbidden-server-egress": "assertion",
  "forbidden-storage-write": "assertion",
  "incorrect-permissions": "assertion",
  "missing-script-execution": "assertion",
  "page-interaction-failed": "assertion",
  "page-unresponsive": "assertion",
  "unexpected-banner": "assertion",

  "audit-metric-unavailable": "incomplete",
  "audit-page-error": "incomplete",
  "observation-window-exceeded": "incomplete",
  "page-input-unobserved": "incomplete",
  "required-measurement-unavailable": "incomplete",
  "restoration-not-ready": "incomplete",
  "server-cold-encoding": "incomplete",
  "server-evidence-unavailable": "incomplete",
  "state-unavailable": "incomplete",
  "unsupported-action": "incomplete",
  "unsupported-preferences": "incomplete",

  "audit-context": "infrastructure",
  "audit-measurement": "infrastructure",
  "browser-context": "infrastructure",
  "sample-browser": "infrastructure",
  "visitor-preparation": "infrastructure",
  "visitor-storage": "infrastructure",
} as const;
export type FailureCode = keyof typeof FAILURE_CODES;
export type FailureClass = (typeof FAILURE_CODES)[FailureCode];

/** The runner records a followup probe's failures on the primary sample under this prefix. */
const FOLLOWUP_PREFIX = "followup:";
export const followupFailureCode = (code: string) =>
  `${FOLLOWUP_PREFIX}${code}`;
/** The code without the followup prefix, so both probes share one vocabulary. */
export const unprefixedFailureCode = (code: string) =>
  code.startsWith(FOLLOWUP_PREFIX) ? code.slice(FOLLOWUP_PREFIX.length) : code;

/** Undefined for a code outside the table, such as one from an older runner. */
export function failureClass(code: string): FailureClass | undefined {
  const unprefixed = unprefixedFailureCode(code);
  return Object.hasOwn(FAILURE_CODES, unprefixed)
    ? FAILURE_CODES[unprefixed as FailureCode]
    : undefined;
}
