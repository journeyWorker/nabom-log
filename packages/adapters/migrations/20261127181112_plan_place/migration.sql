ALTER TABLE `occurrence_overrides` ADD `place_text` text;--> statement-breakpoint
ALTER TABLE `occurrence_overrides` ADD `place_region` text;--> statement-breakpoint
ALTER TABLE `occurrence_overrides` ADD `outdoor` integer;--> statement-breakpoint
ALTER TABLE `plan_items` ADD `place_text` text;--> statement-breakpoint
ALTER TABLE `plan_items` ADD `place_region` text;--> statement-breakpoint
ALTER TABLE `plan_items` ADD `outdoor` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `place_text` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `place_region` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `outdoor` integer DEFAULT 0 NOT NULL;