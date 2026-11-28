CREATE TABLE `jobs` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`kind` text NOT NULL,
	`state` text NOT NULL,
	`reason` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`detail` text NOT NULL,
	CONSTRAINT `jobs_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `jobs_state_created` ON `jobs` (`state`,`created_at`);--> statement-breakpoint
CREATE INDEX `jobs_expires` ON `jobs` (`expires_at`);