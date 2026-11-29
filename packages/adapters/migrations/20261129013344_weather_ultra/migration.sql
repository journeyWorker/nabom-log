CREATE TABLE `forecast_ultra` (
	`nx` integer NOT NULL,
	`ny` integer NOT NULL,
	`kind` text NOT NULL,
	`base` text NOT NULL,
	`body` text NOT NULL,
	`taken_at` integer NOT NULL,
	CONSTRAINT `forecast_ultra_pk` PRIMARY KEY(`nx`, `ny`, `kind`)
);
