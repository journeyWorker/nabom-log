/** A D1 on miniflare 5 (the workerd the catalog pins) with the repo's migrations applied. Tests only. */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Miniflare } from "miniflare";
import {
  migrationFiles,
  readMigrationStatements,
  type MigrationFile,
} from "../../packages/adapters/test/sql-d1/migrations.ts";

const QA_MIGRATIONS = join(import.meta.dirname, "../../packages/adapters/migrations-qa");

export interface StartedD1 {
  readonly db: D1Database;
  readonly media: R2Bucket;
  dispose(): Promise<void>;
}

/**
 * Miniflare types its bucket with undici's `Headers`, the Worker's types with the runtime's: the same object, two
 * declarations that do not unify. A type predicate, not a cast, takes it as the Worker's bucket.
 */
const isBucket = (value: unknown): value is R2Bucket =>
  typeof value === "object" && value !== null && "put" in value && "get" in value;

/**
 * One migration in one batch: one trip to workerd for the file, not one for each statement, and each statement still
 * one prepared statement, in the order written (no migration has a statement a transaction cannot hold). What fails
 * says which migration it was.
 */
const apply = async (db: D1Database, { name, statements }: MigrationFile): Promise<void> => {
  try {
    await db.batch(statements.map((statement) => db.prepare(statement)));
  } catch (cause) {
    throw new Error(`migration ${name} failed: ${String(cause)}`, { cause });
  }
};

/** `migrate: false` leaves the database empty: a test that needs data from before a migration applies the files itself. */
export const startD1 = async (
  name: string,
  options: { readonly migrate?: boolean; readonly qa?: boolean | undefined } = {},
): Promise<StartedD1> => {
  const mf = new Miniflare({
    workers: [
      {
        config: {
          name: "d1",
          compatibilityDate: "2026-11-17",
          manifest: {
            mainModule: "index.js",
            modules: { "index.js": { type: "esm", contents: "export default {}" } },
          },
          env: { DB: { type: "d1", id: name }, MEDIA: { type: "r2", name: `${name}-media` } },
        },
      },
    ],
  });
  const db = await mf.getD1Database("DB");
  const bindings = await mf.getBindings();
  const media = bindings["MEDIA"];
  if (!isBucket(media)) throw new Error("miniflare gave no R2 bucket for MEDIA");
  if (options.migrate !== false) {
    for (const migration of migrationFiles()) await apply(db, migration);
    if (options.qa === true)
      for (const file of readdirSync(QA_MIGRATIONS)
        .filter((name) => name.endsWith(".sql"))
        .sort())
        await apply(db, {
          name: file,
          statements: readMigrationStatements(join(QA_MIGRATIONS, file)),
        });
  }
  return { db, media, dispose: () => mf.dispose() };
};
