/**
 * The two D1 databases and the migrations each one takes: the one place their ids are written. `cf` names a database by
 * its id, so the Worker's config (`apps/api/cloudflare.config.ts`), the deploys and the dev tools all read it here.
 */

/** Options of `cf d1 migrations apply`; the folders are relative to the root of the repo, where `cf` runs them. */
const APP_MIGRATIONS = [
  "--dir",
  "packages/adapters/migrations",
  // drizzle-kit 1.0 writes one folder per migration (`<timestamp>_<name>/migration.sql`), not flat files
  "--pattern",
  "packages/adapters/migrations/*/migration.sql",
  "--table",
  "d1_migrations",
];

/** The tables of the test sign-in, recorded in a table of their own: the dev database only (docs/agents/qa.md). */
const QA_MIGRATIONS = ["--dir", "packages/adapters/migrations-qa", "--table", "qa_migrations"];

export interface Database {
  readonly name: string;
  readonly id: string;
  readonly migrations: ReadonlyArray<ReadonlyArray<string>>;
}

export const DATABASES = {
  dev: {
    name: "nabom-log-dev",
    id: "964b357b-b054-4d94-808a-61a90febbca5",
    migrations: [APP_MIGRATIONS, QA_MIGRATIONS],
  },
  production: {
    name: "nabom-log",
    id: "956a8268-2aac-43c8-8665-8ff6c6b412f5",
    migrations: [APP_MIGRATIONS],
  },
} as const satisfies Record<string, Database>;

const migrationsCommands = (
  verb: "apply" | "list",
  database: Database,
): ReadonlyArray<ReadonlyArray<string>> =>
  database.migrations.map((options) => ["d1", "migrations", verb, database.id, ...options]);

/** The `cf` commands that bring a database up to date, in order. They change the remote one unless `--local` is added. */
export const migrationCommands = (database: Database) => migrationsCommands("apply", database);

/** The `cf` commands that print what the database has not taken yet. */
export const pendingMigrationCommands = (database: Database) =>
  migrationsCommands("list", database);
