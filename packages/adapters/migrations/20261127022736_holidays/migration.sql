CREATE TABLE `holidays` (
	`id` text PRIMARY KEY,
	`on` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `holidays_by_on` ON `holidays` (`on`);