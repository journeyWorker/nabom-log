import { describe, expect, test } from "vite-plus/test";
import { unsafeStatements } from "../lib/migration-safety.ts";

const check = (sql: string) => unsafeStatements("20270101000000_x", sql).map((found) => found.why);

describe("a migration that only adds", () => {
  test("deploy.migration.01: creating a table, an index or a column with a default or none is taken", () => {
    expect(
      check(
        "CREATE TABLE `a` (`id` text NOT NULL);--> statement-breakpoint\nCREATE INDEX `i` ON `a` (`id`);--> statement-breakpoint\nALTER TABLE `a` ADD `c` text;--> statement-breakpoint\nALTER TABLE `a` ADD `d` integer DEFAULT 0 NOT NULL;",
      ),
    ).toEqual([]);
  });

  test("deploy.migration.02: a drop, a rename, a NOT NULL column with no default and a delete are refused, each with its reason", () => {
    expect(check("ALTER TABLE `plan_items` DROP COLUMN `by_month_day`;")).toEqual([
      expect.stringContaining("drops"),
    ]);
    expect(check("DROP TABLE `plan_items`;")).toHaveLength(1);
    expect(check("ALTER TABLE `a` RENAME TO `b`;")).toEqual([expect.stringContaining("renames")]);
    expect(check("ALTER TABLE `a` ADD `c` text NOT NULL;")).toEqual([
      expect.stringContaining("NOT NULL"),
    ]);
    expect(check("DELETE FROM `a`;")).toEqual([expect.stringContaining("deletes")]);
  });

  test("deploy.migration.03: one that must says why in a comment and is taken; a word in a comment is not a statement", () => {
    expect(
      check("-- destructive-ok: the old Worker no longer reads it (v4.2)\nDROP TABLE `old`;"),
    ).toEqual([]);
    expect(check("-- a note: we do not DROP anything here\nCREATE TABLE `a` (`id` text);")).toEqual(
      [],
    );
  });
});
