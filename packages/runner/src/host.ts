import { cpus, platform, release } from "node:os";

/**
 * The host fields a run records in its manifest. Batches compare them across
 * entries and CPU calibration checks them, so every reader uses this one form.
 */
export function hostConditions() {
  return {
    cpu: cpus()[0]?.model ?? "unavailable",
    platform: platform(),
    release: release(),
  };
}
