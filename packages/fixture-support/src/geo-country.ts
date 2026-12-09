/**
 * Vercel's edge tells a deployed app where a visitor is with the
 * `x-vercel-ip-country` request header. Fixtures run on a local server with
 * no edge in front, so `--geo-country` sets that header on every upstream
 * request instead. Server-rendered CMPs that pick a jurisdiction from it then
 * render the same banner they would for a visitor from that country.
 */
export function geoCountryHeaders(value?: string): Record<string, string> {
  if (value === undefined) {
    return {};
  }
  if (!/^[A-Z]{2}$/u.test(value)) {
    throw new Error(
      "--geo-country must be a two-letter country code, such as GB."
    );
  }
  return { "x-vercel-ip-country": value };
}
