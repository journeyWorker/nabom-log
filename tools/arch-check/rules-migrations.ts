/** A migration after the baseline only adds (`tools/lib/migration-safety.ts`): what the old Worker reads is never taken away. */
import { unsafeMigrationsIn } from "../lib/migration-safety.ts";
import type { ArchRule } from "./rule.ts";

export const migrationsOnlyAdd: ArchRule = {
  id: "migrations-only-add",
  run: (_sources, { root }) =>
    unsafeMigrationsIn(root).map((found) => ({
      rule: "migrations-only-add",
      path: `packages/adapters/migrations/${found.migration}/migration.sql`,
      line: 0,
      message: `${found.why}: \`${found.statement}\` (a migration that must may say \`-- destructive-ok: <why>\`)`,
    })),
};
