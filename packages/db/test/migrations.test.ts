import { readFile } from "node:fs/promises";

import { Effect } from "effect";
import { expect, test } from "vitest";

import { loadMigrations, splitStatements } from "../src/migrations.ts";

test("splits statements of any kind, keeping semicolons inside bodies, quotes and comments", () => {
  const source = `CREATE TABLE t (id int);
ALTER TABLE t ADD COLUMN note text DEFAULT 'a;b';
COMMENT ON TABLE t IS 'it''s; fine';
-- a comment; not a statement
INSERT INTO t (id) VALUES (1);
CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'no; updates';
END;
$$;
CREATE FUNCTION g() RETURNS int LANGUAGE sql AS $body$ SELECT 1; $body$;
/* block; comment */ DROP TABLE t`;
  expect(splitStatements(source)).toEqual([
    "CREATE TABLE t (id int)",
    "ALTER TABLE t ADD COLUMN note text DEFAULT 'a;b'",
    "COMMENT ON TABLE t IS 'it''s; fine'",
    "-- a comment; not a statement\nINSERT INTO t (id) VALUES (1)",
    "CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RAISE EXCEPTION 'no; updates';\nEND;\n$$",
    "CREATE FUNCTION g() RETURNS int LANGUAGE sql AS $body$ SELECT 1; $body$",
    "/* block; comment */ DROP TABLE t",
  ]);
});

test("the initial migration splits into its CREATE statements, with the trigger function whole", async () => {
  const statements = splitStatements(
    await readFile(
      new URL("../migrations/001_initial.sql", import.meta.url),
      "utf-8"
    )
  );
  expect(statements).toHaveLength(29);
  expect(statements.every((statement) => statement.startsWith("CREATE"))).toBe(
    true
  );
  expect(
    statements.find((statement) => statement.includes("RAISE EXCEPTION"))
  ).toMatch(/^CREATE FUNCTION cookiebench_immutable\(\)[\s\S]*END;\n\$\$$/u);
});

test("registers every numbered SQL file in the migrations directory", async () => {
  const migrations = await Effect.runPromise(loadMigrations);
  expect(migrations.map(([id, name]) => [id, name])).toEqual([[1, "initial"]]);
});
