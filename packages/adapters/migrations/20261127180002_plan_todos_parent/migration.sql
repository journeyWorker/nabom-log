ALTER TABLE `plan_items` ADD `parent_root` text;--> statement-breakpoint
CREATE INDEX `plan_items_owner_parent` ON `plan_items` (`owner`,`parent_root`);