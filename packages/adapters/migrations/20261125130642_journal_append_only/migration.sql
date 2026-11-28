-- Custom SQL migration file, put your code below! --
-- The journal is append-only (ADR 0004 decisions 6, 11, 12). A trigger is a safety net against bugs and mistakes, not a
-- boundary: code that holds the D1 binding can still `DROP TRIGGER`. The conformance suite is what keeps the write path honest.
-- An UPDATE passes only when it changes `payload` alone and the same batch wrote an `erasures` row for that event first.
-- Every column but `payload` is compared with `IS`, not `=`: `occurred_at` and `cause` may be NULL, and `NULL = NULL`
-- is NULL, which would make the WHEN false and let the UPDATE through.
CREATE TRIGGER `journal_no_update` BEFORE UPDATE ON `journal`
WHEN NOT (
  NEW.`owner` IS OLD.`owner` AND NEW.`seq` IS OLD.`seq` AND NEW.`id` IS OLD.`id` AND NEW.`module` IS OLD.`module`
  AND NEW.`type` IS OLD.`type` AND NEW.`subject_kind` IS OLD.`subject_kind` AND NEW.`subject_id` IS OLD.`subject_id`
  AND NEW.`occurred_at` IS OLD.`occurred_at` AND NEW.`recorded_at` IS OLD.`recorded_at` AND NEW.`actor` IS OLD.`actor`
  AND NEW.`schema_version` IS OLD.`schema_version` AND NEW.`cause` IS OLD.`cause`
  AND EXISTS (SELECT 1 FROM `erasures` e WHERE e.`owner` = OLD.`owner` AND e.`seq` = OLD.`seq`)
)
BEGIN
  SELECT RAISE(ABORT, 'journal is append-only');
END;
--> statement-breakpoint
-- A DELETE passes only when the same batch wrote a `purges` row for that owner first (account deletion).
CREATE TRIGGER `journal_no_delete` BEFORE DELETE ON `journal`
WHEN NOT EXISTS (SELECT 1 FROM `purges` p WHERE p.`owner` = OLD.`owner`)
BEGIN
  SELECT RAISE(ABORT, 'journal is append-only');
END;
