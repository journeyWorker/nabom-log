CREATE TABLE `feedback` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`kind` text NOT NULL,
	`text` text NOT NULL,
	`context` text NOT NULL,
	`created_at` integer NOT NULL,
	`day` text NOT NULL,
	`state` text NOT NULL,
	`issue_number` integer,
	`issue_state` text,
	`checked_at` integer,
	`reason` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT `feedback_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `feedback_owner_day` ON `feedback` (`owner`,`day`);--> statement-breakpoint
CREATE INDEX `feedback_owner_created` ON `feedback` (`owner`,`created_at`);--> statement-breakpoint
CREATE INDEX `feedback_state_updated` ON `feedback` (`state`,`updated_at`);