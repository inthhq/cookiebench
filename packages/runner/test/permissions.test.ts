import { ScenarioConfig } from "@cookiebench/schema";
import { describe, expect, it } from "vitest";

import {
  expectedPermissions,
  expectedScriptCount,
  REJECTED,
} from "../src/permissions.ts";

/*
 * Eight places used to derive allowed categories from the action and visitor.
 * Each `legacy` function below is a verbatim copy of one of them, kept here so
 * every derivation the runner now makes from expectedPermissions is checked
 * against the rule it replaced, for every action, visitor and category list.
 */
type Scenario = Pick<
  typeof ScenarioConfig.Type,
  "action" | "visitor" | "workload"
>;

// oxlint-disable-next-line sort-keys -- The copies follow the order of the code they came from.
const legacy = {
  // scenario.ts expectedChoice: the state checked after an action navigates.
  expectedChoice(scenario: Scenario) {
    if (scenario.action === "accept") {
      return {
        allowedCategories: scenario.workload.categories,
        consent: "accepted",
      };
    }
    if (scenario.action === "save") {
      return {
        allowedCategories: scenario.workload.categories.slice(0, 1),
        consent: "custom",
      };
    }
    return { allowedCategories: [], consent: "rejected" };
  },
  // scenario.ts prime: the state visitor preparation commits.
  preparation(scenario: Scenario) {
    return {
      allowedCategories:
        scenario.visitor === "returning-accepted"
          ? scenario.workload.categories
          : [],
      consent:
        scenario.visitor === "returning-accepted" ? "accepted" : "rejected",
    };
  },
  // scenario.ts late action inspection.
  lateInspection(scenario: Scenario) {
    let expectedCategories: readonly string[] = [];
    if (scenario.action === "accept") {
      expectedCategories = scenario.workload.categories;
    }
    if (scenario.action === "save") {
      expectedCategories = scenario.workload.categories.slice(0, 1);
    }
    return expectedCategories;
  },
  // scenario.ts initialAllowed and finalAllowed for marker checks.
  markers(scenario: Scenario) {
    const initialAllowed =
      scenario.visitor === "returning-accepted"
        ? scenario.workload.categories
        : [];
    let finalAllowed: readonly string[] = initialAllowed;
    if (scenario.action === "accept") {
      finalAllowed = scenario.workload.categories;
    }
    if (scenario.action === "save") {
      finalAllowed = scenario.workload.categories.slice(0, 1);
    }
    if (scenario.action === "reject" || scenario.action === "withdraw") {
      finalAllowed = [];
    }
    return { finalAllowed, initialAllowed };
  },
  // scenario.ts server egress before the input.
  egressBeforeInput(scenario: Scenario) {
    return scenario.visitor === "returning-accepted"
      ? scenario.workload.categories
      : [];
  },
  // browser-observer.ts effectiveAt, which stays in the serialized observer.
  effective(scenario: Scenario) {
    const armedAction = scenario.action;
    const config = { categories: scenario.workload.categories };
    let expectedCategories: readonly string[] | undefined;
    if (armedAction === "accept") {
      expectedCategories = config.categories;
    }
    if (armedAction === "reject" || armedAction === "withdraw") {
      expectedCategories = [];
    }
    if (armedAction === "save") {
      expectedCategories = config.categories.slice(0, 1);
    }
    return expectedCategories;
  },
  // measure.ts action.scripts-complete expected count.
  scriptsComplete(scenario: Scenario) {
    let expected = 0;
    if (scenario.action === "accept") {
      expected = scenario.workload.scriptCount;
    }
    if (scenario.action === "save") {
      expected = Math.ceil(
        scenario.workload.scriptCount / scenario.workload.categories.length
      );
    }
    return expected;
  },
  // scenario.ts missing-script-execution expected count.
  roundRobin(scenario: Scenario, finalAllowed: readonly string[]) {
    return Array.from(
      { length: scenario.workload.scriptCount },
      (_, i) =>
        scenario.workload.categories[i % scenario.workload.categories.length]
    ).filter((category) => finalAllowed.includes(category)).length;
  },
};

const actions = ScenarioConfig.fields.action.literals;
const visitors = ScenarioConfig.fields.visitor.literals;
// The schema requires distinct categories, and at least one when scripts run.
const workloads = [
  { categories: [], scriptCount: 0 },
  { categories: ["analytics"], scriptCount: 0 },
  { categories: ["analytics"], scriptCount: 3 },
  { categories: ["measurement", "marketing"], scriptCount: 2 },
  { categories: ["marketing", "measurement"], scriptCount: 5 },
  { categories: ["a", "b", "c"], scriptCount: 7 },
  { categories: ["a", "b", "c", "d"], scriptCount: 2 },
];
const scenarios = actions.flatMap((action) =>
  visitors.flatMap((visitor) =>
    workloads.map((workload) => ({ action, visitor, workload }))
  )
);

describe("expectedPermissions matches every rule it replaced", () => {
  it.each(scenarios)(
    "$action, $visitor, $workload.categories x $workload.scriptCount",
    (scenario) => {
      const permissions = expectedPermissions(scenario);
      const { finalAllowed, initialAllowed } = legacy.markers(scenario);
      expect(permissions.action ?? REJECTED).toEqual(
        legacy.expectedChoice(scenario)
      );
      expect((permissions.action ?? REJECTED).allowedCategories).toEqual(
        legacy.lateInspection(scenario)
      );
      expect(permissions.initial).toEqual(initialAllowed);
      expect(permissions.final).toEqual(finalAllowed);
      expect(permissions.initial).toEqual(legacy.egressBeforeInput(scenario));
      expect(permissions.action?.allowedCategories).toEqual(
        legacy.effective(scenario)
      );
      expect(expectedScriptCount(scenario.workload, permissions.final)).toBe(
        legacy.roundRobin(scenario, finalAllowed)
      );
      // Only a positive expected count is ever compared.
      expect(
        expectedScriptCount(
          scenario.workload,
          permissions.action?.allowedCategories ?? []
        )
      ).toBe(legacy.scriptsComplete(scenario) || 0);
      if (scenario.visitor !== "fresh") {
        expect(permissions.preparation).toEqual(legacy.preparation(scenario));
      }
    }
  );
});
