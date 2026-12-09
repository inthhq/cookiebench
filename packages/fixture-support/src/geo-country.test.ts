import { describe, expect, it } from "vitest";

import { geoCountryHeaders } from "./geo-country.ts";

describe("--geo-country", () => {
  it("sends the country upstream as Vercel's location header", () => {
    expect(geoCountryHeaders("GB")).toEqual({ "x-vercel-ip-country": "GB" });
  });

  it("adds no header when the option is absent", () => {
    expect(geoCountryHeaders()).toEqual({});
  });

  it.each(["gb", "GBR", "", "G1"])("rejects %j", (value) => {
    expect(() => geoCountryHeaders(value)).toThrow(/two-letter country code/u);
  });
});
