import { readdir, readFile } from "node:fs/promises";

import * as PgMigrator from "@effect/sql-pg/PgMigrator";
import { Effect } from "effect";
import * as SqlClient from "effect/unstable/sql/SqlClient";

const directory = new URL("../migrations/", import.meta.url);

/**
 * Splits a migration into statements at semicolons outside quotes, comments
 * and dollar-quoted bodies. The driver prepares each query, and Postgres
 * prepares one statement at a time.
 */
export function splitStatements(source: string): string[] {
  const statements: string[] = [];
  let start = 0;
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index);
    const dollar = /^\$[A-Za-z_]?\w*\$/u.exec(rest)?.[0];
    let skipTo: number | undefined;
    if (dollar) {
      const end = source.indexOf(dollar, index + dollar.length);
      skipTo = end === -1 ? source.length : end + dollar.length;
    } else if (rest.startsWith("--")) {
      const end = source.indexOf("\n", index);
      skipTo = end === -1 ? source.length : end + 1;
    } else if (rest.startsWith("/*")) {
      const end = source.indexOf("*/", index + 2);
      skipTo = end === -1 ? source.length : end + 2;
    } else if (rest.startsWith("'") || rest.startsWith('"')) {
      const quote = source.charAt(index);
      let end = index + 1;
      while (end < source.length) {
        if (source[end] === quote) {
          // A doubled quote is an escaped quote inside the literal.
          if (source[end + 1] !== quote) {
            break;
          }
          end += 1;
        }
        end += 1;
      }
      skipTo = end + 1;
    } else if (rest.startsWith(";")) {
      statements.push(source.slice(start, index));
      start = index + 1;
    }
    index = skipTo ?? index + 1;
  }
  statements.push(source.slice(start));
  return statements.map((statement) => statement.trim()).filter(Boolean);
}

/** Every `NNN_name.sql` file in the migrations directory, ordered by its number. */
export const loadMigrations: PgMigrator.Loader = Effect.gen(
  function* loadMigrations() {
    const files = yield* Effect.tryPromise({
      catch: (cause) =>
        new PgMigrator.MigrationError({
          cause,
          kind: "BadState",
          message: "Could not read the migrations directory",
        }),
      try: () => readdir(directory),
    });
    return files
      .flatMap((file) => {
        const groups = /^(?<id>\d+)_(?<name>.+)\.sql$/u.exec(file)?.groups;
        return groups?.id && groups.name
          ? [{ file, id: Number(groups.id), name: groups.name }]
          : [];
      })
      .toSorted((a, b) => a.id - b.id)
      .map(({ file, id, name }): PgMigrator.ResolvedMigration => [
        id,
        name,
        Effect.succeed(
          Effect.gen(function* migration() {
            const sql = yield* SqlClient.SqlClient;
            const source = yield* Effect.tryPromise(() =>
              readFile(new URL(file, directory), "utf-8")
            );
            for (const statement of splitStatements(source)) {
              yield* sql.unsafe(statement);
            }
          })
        ),
      ]);
  }
);

export const migrateEffect = PgMigrator.run({
  loader: loadMigrations,
  table: "cookiebench_migrations",
});
