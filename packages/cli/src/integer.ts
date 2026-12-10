/** A whole-number option of at least `min`, or `fallback` when it was not given. */
export function integer(
  value: string | undefined,
  fallback: number,
  min: number,
  name: string
): number {
  if (value === undefined) {
    return fallback;
  }
  const number = Number(value);
  if (!/^\d+$/u.test(value) || !Number.isSafeInteger(number) || number < min) {
    throw new Error(`${name} must be an integer of at least ${min}.`);
  }
  return number;
}
