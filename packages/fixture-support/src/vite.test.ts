import { describe, expect, it } from "vitest";

import { baselineWithoutPrefetch } from "./vite.ts";

const html = (id: string) =>
  `<head><script id="${id}">fetch("/v1/consent/init")</script></head>`;

describe("baselineWithoutPrefetch", () => {
  const { handler } = baselineWithoutPrefetch().transformIndexHtml;

  it("drops the c15t and Inth /init prefetch from the baseline only", () => {
    for (const id of [
      "inth-initial-data-prefetch",
      "c15t-initial-data-prefetch",
    ]) {
      expect(handler(html(id), { filename: "/app/baseline.html" })).toBe(
        "<head></head>"
      );
      expect(handler(html(id), { filename: "/app/index.html" })).toBe(html(id));
    }
  });
});
