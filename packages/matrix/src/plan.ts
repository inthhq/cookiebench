import { vendors } from "@cookiebench/fixture-support/products";
import type { Vendor } from "@cookiebench/fixture-support/products";

import { loadApps } from "./apps.ts";
import type { App } from "./apps.ts";
import { armName } from "./config.ts";
import type { Arm, CellSpec } from "./config.ts";
import { profileNames } from "./protocol.ts";
import type { ProfileName } from "./protocol.ts";

export interface Cell extends CellSpec {
  /** Stable and filesystem-safe, such as `react.inth.desktop.inth`. */
  readonly id: string;
}

export interface PlanOptions {
  readonly apps?: readonly App[];
  /** Apps by directory name (`with-inth-react`) or framework (`react`). Default: all. */
  readonly only?: readonly string[];
  /** Product or vendor names to measure. Default: all. */
  readonly arms?: readonly string[];
  readonly profiles?: readonly ProfileName[];
  /**
   * How many arms share one machine with their baseline. Fewer arms per cell
   * means more cells that each finish sooner.
   */
  readonly armsPerCell?: number;
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isSafeInteger(size) || size < 1) {
    throw new Error(
      `Arms per cell must be a whole number of at least 1, not ${size}.`
    );
  }
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
}

function cell(
  app: App,
  profile: ProfileName,
  arms: Arm[],
  registeredHost?: string
): Cell {
  return {
    app,
    arms,
    id: [app.name, app.product, profile, ...arms.map(armName)].join("."),
    profile,
    ...(registeredHost ? { registeredHost } : {}),
  };
}

/**
 * The matrix: on each app, its product, and on the app that hosts vendors,
 * every vendor injected into its baseline. A vendor bound to a registered
 * host gets its own cell, since its baseline must serve on that host too.
 */
export function planMatrix(options: PlanOptions = {}): Cell[] {
  const apps = (options.apps ?? loadApps()).filter(
    (app) =>
      !options.only ||
      options.only.some(
        (name) => name === app.framework || app.directory.endsWith(`/${name}`)
      )
  );
  const wanted = (arm: Arm) =>
    !options.arms || options.arms.includes(armName(arm));
  const armsPerCell = options.armsPerCell ?? 1;
  const cells: Cell[] = [];
  for (const profile of options.profiles ?? profileNames) {
    for (const app of apps) {
      const local: Arm[] = [{ product: app.product }];
      const hosted: Arm[] = [];
      if (app.vendors) {
        for (const vendor of Object.keys(vendors) as Vendor[]) {
          ("registeredHost" in vendors[vendor] ? hosted : local).push({
            vendor,
          });
        }
      }
      for (const arms of chunk(local.filter(wanted), armsPerCell)) {
        cells.push(cell(app, profile, arms));
      }
      for (const arm of hosted.filter(wanted)) {
        const { vendor } = arm as { vendor: Vendor };
        cells.push(
          cell(
            app,
            profile,
            [arm],
            (vendors[vendor] as { registeredHost: string }).registeredHost
          )
        );
      }
    }
  }
  return cells;
}
