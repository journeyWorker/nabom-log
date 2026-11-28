CREATE TABLE `day_entries` (
	`owner` text NOT NULL,
	`day` text NOT NULL,
	`mood` text,
	`line` text,
	`diary` text,
	CONSTRAINT `day_entries_pk` PRIMARY KEY(`owner`, `day`)
);
--> statement-breakpoint
CREATE TABLE `moods` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`name` text NOT NULL,
	`emoji` text NOT NULL,
	`position` integer NOT NULL,
	`hidden` integer NOT NULL,
	`face` text NOT NULL,
	CONSTRAINT `moods_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`day` text NOT NULL,
	`position` integer NOT NULL,
	CONSTRAINT `photos_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE TABLE `uploads` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`size` integer NOT NULL,
	`thumbnail_size` integer NOT NULL,
	`image_sha256` text NOT NULL,
	`thumbnail_sha256` text NOT NULL,
	CONSTRAINT `uploads_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `photos_owner_day` ON `photos` (`owner`,`day`,`id`);