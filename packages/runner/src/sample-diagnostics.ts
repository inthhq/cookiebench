import type {
  DeviceProfile,
  FixtureConfig,
  ScenarioConfig,
} from "@cookiebench/schema";

import type {
  ActionInspection,
  BrowserObservations,
} from "./browser-observer.ts";
import type { DocumentEvidence, PublicStateEvidence } from "./navigation.ts";
import type { NetworkCoverage, NetworkRequest } from "./network.ts";

/** Browser-clock bounds of one declared draft selection before the commit. */
export interface ChoicePreparation {
  selector: string;
  startedAt: number;
  completedAt: number;
}

/** Browser-clock bounds of the actionability trial before the commit. */
export interface CommitPreparation extends ChoicePreparation {
  method: string;
}

/** An action inspection taken after the measurement cutoff. */
export type LateActionObservation = ActionInspection & {
  complete: boolean;
  deadlineAt: number;
};

/**
 * When the followup page input was planned and when a document recorded it.
 * Lateness is only computed within the measured document.
 */
export function followupTiming(
  pageAction: string | undefined,
  data: BrowserObservations,
  timeOrigin: number,
  documentEvidence: readonly DocumentEvidence[],
  followupOffsetMs: number
) {
  const captured = documentEvidence.find((entry) =>
    entry.observations.inputs.some((input) => input.target === pageAction)
  );
  const local = data.inputs.find((input) => input.target === pageAction);
  const actual =
    local ??
    captured?.observations.inputs.find((input) => input.target === pageAction);
  const actualOrigin = local ? timeOrigin : captured?.timeOrigin;
  const planned = data.input ? data.input.at + followupOffsetMs : undefined;
  return {
    actualAt: actual?.at,
    actualTimeOrigin: actualOrigin,
    crossDocument: actualOrigin !== undefined && actualOrigin !== timeOrigin,
    latenessMs:
      actual !== undefined &&
      planned !== undefined &&
      actualOrigin === timeOrigin
        ? actual.at - planned
        : undefined,
    plannedAt: planned,
    plannedTimeOrigin: timeOrigin,
  };
}

/** The raw evidence a sample keeps beside its measurements and failures. */
// oxlint-disable-next-line complexity -- One flat record; each optional field is a single conditional.
export function sampleDiagnostics(evidence: {
  actionNavigated: boolean;
  actionNavigation: PublicStateEvidence | undefined;
  navigationStateChecked: boolean;
  browserErrors: string[];
  choicePreparation: ChoicePreparation[];
  commitPreparation: CommitPreparation | undefined;
  /** Observations of the measured document: the original one if retained. */
  data: BrowserObservations;
  documentEvidence: DocumentEvidence[];
  /** The expected choice allows nothing, so a new document can be checked. */
  expectsNoCategories: boolean;
  finalDocumentData: BrowserObservations;
  fixture: FixtureConfig;
  lateActionObservation: LateActionObservation | undefined;
  networkCoverage: NetworkCoverage;
  persistenceVerified: boolean | undefined;
  probe: "primary" | "followup" | undefined;
  profile: DeviceProfile;
  requests: NetworkRequest[];
  restoration: PublicStateEvidence | undefined;
  retained: DocumentEvidence | undefined;
  scenario: ScenarioConfig;
  serverEvents: unknown;
  timeOrigin: number;
  unthrottledTargets: string[];
  userAgent: string;
  windowEnd: number;
}): Record<string, unknown> {
  const {
    actionNavigated,
    actionNavigation,
    choicePreparation,
    data,
    finalDocumentData,
    fixture,
    profile,
    retained,
    scenario,
    timeOrigin,
  } = evidence;
  return {
    actionCorrectness: actionNavigation
      ? {
          method:
            "post-navigation public readiness, consent, exact category equality and dismissed controls; independent of timing availability",
          reason: actionNavigation.reason,
          verified: actionNavigation.matches,
        }
      : undefined,
    actionNavigated,
    actionNavigation,
    browserErrors: evidence.browserErrors,
    cache: scenario.cache,
    choicePreparation,
    choicePreparationMethod:
      "automation bounds from browser performance.now before and after each declared selection; final commit uses captured trusted event.timeStamp",
    choicePreparationToDismissedMs:
      !actionNavigated && choicePreparation[0] && data.dismissedAt !== undefined
        ? data.dismissedAt - choicePreparation[0].startedAt
        : undefined,
    choicePreparationToEffectiveMs:
      !actionNavigated && choicePreparation[0] && data.effectiveAt !== undefined
        ? data.effectiveAt - choicePreparation[0].startedAt
        : undefined,
    commitPreparation: evidence.commitPreparation,
    correctnessChecksCompleted:
      !actionNavigated ||
      Boolean(
        actionNavigation?.matches &&
        retained?.reason !== "input" &&
        retained &&
        evidence.navigationStateChecked &&
        evidence.expectsNoCategories
      ),
    deviceEmulation: {
      hasTouch: profile.hasTouch ?? false,
      isMobile: profile.isMobile,
      unthrottledTargets: evidence.unthrottledTargets,
      userAgent: evidence.userAgent,
    },
    documentEvidence: evidence.documentEvidence,
    followupOffsetMs: scenario.followupOffsetMs,
    followupTiming: followupTiming(
      fixture.adapter.pageAction,
      data,
      timeOrigin,
      evidence.documentEvidence,
      scenario.followupOffsetMs
    ),
    inputPolicy:
      "one attempt; actual event.timeStamp; forced pointer dispatch avoids actionability waits",
    lateActionObservation: evidence.lateActionObservation,
    measurementWindowEnd: evidence.windowEnd,
    networkCoverage: evidence.networkCoverage,
    observationMs: scenario.observationMs,
    observations: data,
    persistenceVerified: evidence.persistenceVerified,
    postNavigationObservations: actionNavigated ? finalDocumentData : undefined,
    probe: evidence.probe ?? "primary",
    readinessAt: data.readyAt,
    readinessSource: fixture.adapter.readinessSource ?? "selector",
    readinessToInputMs:
      data.readyAt !== undefined && data.input
        ? data.input.at - data.readyAt
        : undefined,
    requests: evidence.requests,
    restoration: evidence.restoration,
    serverEvents: evidence.serverEvents ?? {
      unavailable: "Fixture has no controlled server event endpoint",
    },
    timeOrigin,
    visitor: scenario.visitor,
  };
}
