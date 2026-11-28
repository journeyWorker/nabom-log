CREATE TABLE `occurrence_overrides` (
	`owner` text NOT NULL,
	`series_id` text NOT NULL,
	`original_date` text NOT NULL,
	`outcome` text,
	`done_on` text,
	`excluded` integer DEFAULT 0 NOT NULL,
	`moved_to_kind` text,
	`moved_to_on` text,
	`moved_item_id` text,
	CONSTRAINT `occurrence_overrides_pk` PRIMARY KEY(`owner`, `series_id`, `original_date`)
);
--> statement-breakpoint
CREATE TABLE `plan_series` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`by_month_day` integer NOT NULL,
	`start` text NOT NULL,
	`until` text,
	CONSTRAINT `plan_series_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
-- No table has a foreign key (ADR 0007), so the rebuild needs no PRAGMA.
CREATE TABLE `__new_plan_items` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`placement` text DEFAULT 'date' NOT NULL,
	`on` text,
	`outcome` text NOT NULL,
	`done_on` text,
	`moved` integer DEFAULT 0 NOT NULL,
	`moved_to_kind` text,
	`moved_to_on` text,
	`moved_from_id` text,
	`moved_from_on` text,
	`chain_root` text NOT NULL,
	`chain_root_on` text,
	CONSTRAINT `plan_items_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
-- Every item written so far is a lone item on a day: its chain is itself and began on its day.
INSERT INTO `__new_plan_items`(`owner`, `id`, `title`, `category`, `on`, `outcome`, `done_on`, `chain_root`, `chain_root_on`) SELECT `owner`, `id`, `title`, `category`, `on`, `outcome`, `done_on`, `id`, `on` FROM `plan_items`;--> statement-breakpoint
DROP TABLE `plan_items`;--> statement-breakpoint
ALTER TABLE `__new_plan_items` RENAME TO `plan_items`;--> statement-breakpoint
CREATE INDEX `plan_items_owner_on` ON `plan_items` (`owner`,`on`,`id`);--> statement-breakpoint
CREATE INDEX `plan_items_owner_chain` ON `plan_items` (`owner`,`chain_root`);--> statement-breakpoint
CREATE INDEX `plan_series_owner_start` ON `plan_series` (`owner`,`start`);