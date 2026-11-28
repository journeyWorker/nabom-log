CREATE TABLE `forecast_mid` (
	`reg_id` text NOT NULL,
	`kind` text NOT NULL,
	`tm_fc` text NOT NULL,
	`body` text NOT NULL,
	`taken_at` integer NOT NULL,
	CONSTRAINT `forecast_mid_pk` PRIMARY KEY(`reg_id`, `kind`)
);
--> statement-breakpoint
CREATE TABLE `forecast_short` (
	`nx` integer NOT NULL,
	`ny` integer NOT NULL,
	`base` text NOT NULL,
	`body` text NOT NULL,
	`taken_at` integer NOT NULL,
	CONSTRAINT `forecast_short_pk` PRIMARY KEY(`nx`, `ny`)
);
--> statement-breakpoint
CREATE TABLE `forecast_uv` (
	`area_no` text PRIMARY KEY,
	`base` text NOT NULL,
	`body` text NOT NULL,
	`taken_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`endpoint` text NOT NULL UNIQUE,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `push_subscriptions_pk` PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE TABLE `rain_notices` (
	`owner` text NOT NULL,
	`key` text NOT NULL,
	`state` text NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `rain_notices_pk` PRIMARY KEY(`owner`, `key`)
);
--> statement-breakpoint
CREATE TABLE `region_zones` (
	`code` text PRIMARY KEY,
	`ta_reg_id` text NOT NULL,
	`land_reg_id` text
);
--> statement-breakpoint
CREATE TABLE `weather_settings` (
	`owner` text PRIMARY KEY,
	`home_region` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `rain_notices_by_time` ON `rain_notices` (`updated_at`);