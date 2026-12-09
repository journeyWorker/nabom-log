import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS = join(import.meta.dirname, "..", "..", "migrations");

/**
 * The statements of the repo's migration files, in the order `wrangler d1 migrations apply` runs them (the folder
 * names start with the time drizzle-kit made them at). A file is split at drizzle-kit's `--> statement-breakpoint`
 * comments; the two triggers of the custom migration carry one between them, and each is one statement with its own
 * `BEGIN … END;`. These are the same files the remote D1 gets.
 */
export interface MigrationFile {
  readonly name: string;
  readonly statements: ReadonlyArray<string>;
}

/** The migration files in the order they run, each with its statements. */
export const migrationFiles = (): ReadonlyArray<MigrationFile> =>
  readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => ({
      name,
      statements: readMigrationStatements(join(MIGRATIONS, name, "migration.sql")),
    }));

export const migrationStatements = (): ReadonlyArray<string> =>
  migrationFiles().flatMap((file) => file.statements);

export const readMigrationStatements = (path: string): ReadonlyArray<string> =>
  readFileSync(path, "utf8")
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");
