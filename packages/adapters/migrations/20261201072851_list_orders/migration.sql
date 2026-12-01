CREATE TABLE `list_orders` (
	`owner` text NOT NULL,
	`list` text NOT NULL,
	`on` text,
	`names` text NOT NULL,
	CONSTRAINT `list_orders_pk` PRIMARY KEY(`owner`, `list`)
);
--> statement-breakpoint
CREATE INDEX `list_orders_owner_on` ON `list_orders` (`owner`,`on`);