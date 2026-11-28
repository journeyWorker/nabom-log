CREATE TABLE `rest_periods` (
	`owner` text NOT NULL,
	`rest_id` text NOT NULL,
	`routine_id` text NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text,
	`review_on` text,
	CONSTRAINT `rest_periods_pk` PRIMARY KEY(`owner`, `rest_id`, `routine_id`)
);
--> statement-breakpoint
CREATE TABLE `routines` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`position` integer NOT NULL,
	`created_on` text NOT NULL,
	`day_rules` text NOT NULL,
	`archived_from` text,
	CONSTRAINT `routines_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE TABLE `stickers` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`routine_id` text NOT NULL,
	`on` text NOT NULL,
	`kind` text NOT NULL,
	CONSTRAINT `stickers_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `rest_periods_owner_routine` ON `rest_periods` (`owner`,`routine_id`,`starts_on`);--> statement-breakpoint
CREATE INDEX `routines_owner_position` ON `routines` (`owner`,`position`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `stickers_owner_routine_on` ON `stickers` (`owner`,`routine_id`,`on`);--> statement-breakpoint
CREATE INDEX `stickers_owner_on` ON `stickers` (`owner`,`on`,`id`);