CREATE INDEX `idempotency_committed_at` ON `idempotency` (`committed_at`);--> statement-breakpoint
CREATE INDEX `journal_owner_id` ON `journal` (`owner`,`id`);--> statement-breakpoint
CREATE INDEX `occurrence_overrides_outdoor_date` ON `occurrence_overrides` (`outdoor`,`original_date`);--> statement-breakpoint
CREATE INDEX `plan_items_owner_done` ON `plan_items` (`owner`,`done_on`);--> statement-breakpoint
CREATE INDEX `plan_items_outdoor_on` ON `plan_items` (`outdoor`,`outcome`,`on`);--> statement-breakpoint
CREATE INDEX `plan_series_outdoor_start` ON `plan_series` (`outdoor`,`start`);