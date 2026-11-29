/**
 * Migrations only add (architecture 4.5, `deploy-prod.ts`): the Worker that runs while a migration is applied, and the
 * one a rollback puts back, must work on the schema after it. So a migration after the baseline may create a table, an
 * index or a column the old code does not read, and may not drop or rename anything, and may not add a column that is
 * `NOT NULL` with no default (an old insert would fail). A migration that must do one of these says so in a comment
 * line, `-- destructive-ok: <why, and how the old Worker is kept working>`, and a person has read it.
 *
 * The migrations up to {@link BASELINE} are already on production: they are not asked.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The last migration that was on production when this rule began. */
export const BASELINE = "20261129080420_someday_done";

export const DESTRUCTIVE_OK = "-- destructive-ok:";

export interface Finding {
  readonly migration: string;
  readonly statement: string;
  readonly why: string;
}

const RULES: ReadonlyArray<{
  readonly why: string;
  readonly test: (statement: string) => boolean;
}> = [
  {
    why: "drops something the old Worker may still read",
    test: (s) => /\bDROP\s+(TABLE|COLUMN|INDEX|TRIGGER|VIEW)\b/i.test(s),
  },
  { why: "renames something the old Worker reads by its name", test: (s) => /\bRENAME\b/i.test(s) },
  {
    why: "adds a NOT NULL column with no default: an insert of the old Worker would fail",
    test: (s) => /\bADD\b/i.test(s) && /\bNOT\s+NULL\b/i.test(s) && !/\bDEFAULT\b/i.test(s),
  },
  {
    why: "deletes rows the old Worker may still need",
    test: (s) => /^\s*DELETE\s+FROM\b/i.test(s),
  },
];

/** The statements of a migration that break the rule, unless the migration is marked as destructive on purpose. */
export const unsafeStatements = (migration: string, sql: string): ReadonlyArray<Finding> => {
  if (sql.includes(DESTRUCTIVE_OK)) return [];
  return sql
    .replaceAll(/^\s*--(?!>).*$/gm, "")
    .split(/-->\s*statement-breakpoint|;\s*$/m)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "")
    .flatMap((statement) =>
      RULES.filter((rule) => rule.test(statement)).map((rule) => ({
        migration,
        statement: statement.slice(0, 120),
        why: rule.why,
      })),
    );
};

/** The migrations of a tree after the baseline, in order, with their SQL. */
export const migrationsAfterBaseline = (
  root: string,
): ReadonlyArray<{ readonly name: string; readonly sql: string }> => {
  const dir = join(root, "packages/adapters/migrations");
  let names: ReadonlyArray<string>;
  try {
    names = readdirSync(dir).toSorted();
  } catch {
    // failure-policy: a tree with no migrations (a scratch tree of a test) has nothing to refuse
    return [];
  }
  return names
    .filter((name) => /^\d{14}_/.test(name) && name > BASELINE)
    .map((name) => ({ name, sql: readFileSync(join(dir, name, "migration.sql"), "utf8") }));
};

export const unsafeMigrationsIn = (root: string): ReadonlyArray<Finding> =>
  migrationsAfterBaseline(root).flatMap(({ name, sql }) => unsafeStatements(name, sql));
