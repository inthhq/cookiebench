import type { ScenarioConfig } from "@cookiebench/schema";

/** A public consent state: the consent value and the categories it allows. */
export interface ConsentChoice {
  consent: string;
  allowedCategories: readonly string[];
}

type Categories = readonly string[];

/**
 * The choice each committing action makes, among the workload categories.
 * A save keeps only the first declared category: the fixtures' category
 * toggle maps to it.
 */
const CHOICES = {
  accept: (categories: Categories) => ({
    allowedCategories: categories,
    consent: "accepted",
  }),
  reject: () => ({ allowedCategories: [], consent: "rejected" }),
  save: (categories: Categories) => ({
    allowedCategories: categories.slice(0, 1),
    consent: "custom",
  }),
  withdraw: () => ({ allowedCategories: [], consent: "rejected" }),
} satisfies Partial<
  Record<ScenarioConfig["action"], (categories: Categories) => ConsentChoice>
>;

/** The state the runner checks after an action; load and preferences check as a rejection. */
export const REJECTED: ConsentChoice = CHOICES.reject();

/**
 * What a scenario permits before and after its measured input. A returning
 * visitor starts from the choice its preparation committed; a fresh visitor
 * starts with nothing allowed. Accept, save, reject and withdraw replace that
 * choice; load and preferences leave it.
 */
export function expectedPermissions(
  scenario: Pick<ScenarioConfig, "action" | "visitor" | "workload">
): {
  /** The choice a returning visitor's preparation commits. */
  preparation: ConsentChoice;
  /** The choice the measured action commits, if it commits one. */
  action: ConsentChoice | undefined;
  /** Categories allowed before the measured input. */
  initial: Categories;
  /** Categories allowed from the measured input on. */
  final: Categories;
} {
  const { categories } = scenario.workload;
  const preparation =
    scenario.visitor === "returning-accepted"
      ? CHOICES.accept(categories)
      : CHOICES.reject();
  const action = Object.hasOwn(CHOICES, scenario.action)
    ? CHOICES[scenario.action as keyof typeof CHOICES](categories)
    : undefined;
  return {
    action,
    final: action?.allowedCategories ?? preparation.allowedCategories,
    initial: preparation.allowedCategories,
    preparation,
  };
}

/**
 * Controlled scripts a fixture runs when `allowed` is permitted. Fixtures give
 * script i the category `categories[i % categories.length]`.
 */
export function expectedScriptCount(
  workload: ScenarioConfig["workload"],
  allowed: Categories
): number {
  return Array.from(
    { length: workload.scriptCount },
    (_, index) => workload.categories[index % workload.categories.length]
  ).filter((category) => allowed.includes(category)).length;
}
