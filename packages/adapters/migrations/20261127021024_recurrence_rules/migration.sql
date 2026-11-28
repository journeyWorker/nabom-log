ALTER TABLE `occurrence_overrides` ADD `title` text;--> statement-breakpoint
ALTER TABLE `occurrence_overrides` ADD `category` text;--> statement-breakpoint
ALTER TABLE `occurrence_overrides` ADD `when_kind` text;--> statement-breakpoint
ALTER TABLE `occurrence_overrides` ADD `start_time` text;--> statement-breakpoint
ALTER TABLE `occurrence_overrides` ADD `end_time` text;--> statement-breakpoint
ALTER TABLE `occurrence_overrides` ADD `memo` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `rrule` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `when_kind` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `start_time` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `end_time` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `memo` text;--> statement-breakpoint
ALTER TABLE `plan_series` ADD `later` text;--> statement-breakpoint
UPDATE `plan_series` SET `rrule` = CASE
	WHEN `by_month_day` = -1 THEN 'FREQ=MONTHLY;BYMONTHDAY=-1'
	WHEN `by_month_day` >= 29 THEN 'FREQ=MONTHLY;BYMONTHDAY=' || `by_month_day` || ',-1;BYSETPOS=1'
	ELSE 'FREQ=MONTHLY;BYMONTHDAY=' || `by_month_day`
END;--> statement-breakpoint
ALTER TABLE `plan_series` DROP COLUMN `by_month_day`;