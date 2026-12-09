import { expect, it } from "vitest";

import { referenceFixture } from "../src/reference.ts";

it("rejects a misspelled controlled reference variant", () => {
  expect(() => referenceFixture({ variant: "corret" })).toThrow(
    /Unknown reference variant/u
  );
});
