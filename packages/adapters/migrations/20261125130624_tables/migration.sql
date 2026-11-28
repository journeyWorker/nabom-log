CREATE TABLE `erasures` (
	`owner` text NOT NULL,
	`seq` integer NOT NULL,
	`requested_by` text NOT NULL,
	`at` integer NOT NULL,
	CONSTRAINT `erasures_pk` PRIMARY KEY(`owner`, `seq`)
);
--> statement-breakpoint
CREATE TABLE `idempotency` (
	`owner` text NOT NULL,
	`port` text NOT NULL,
	`method` text NOT NULL,
	`key` text NOT NULL,
	`input` text NOT NULL,
	`result` text NOT NULL,
	`committed_at` integer NOT NULL,
	CONSTRAINT `idempotency_pk` PRIMARY KEY(`owner`, `port`, `method`, `key`)
);
--> statement-breakpoint
CREATE TABLE `journal` (
	`owner` text NOT NULL,
	`seq` integer NOT NULL,
	`id` text NOT NULL,
	`module` text NOT NULL,
	`type` text NOT NULL,
	`subject_kind` text NOT NULL,
	`subject_id` text NOT NULL,
	`occurred_at` text,
	`recorded_at` integer NOT NULL,
	`actor` text NOT NULL,
	`schema_version` integer NOT NULL,
	`cause` text,
	`payload` text NOT NULL,
	CONSTRAINT `journal_pk` PRIMARY KEY(`owner`, `seq`)
);
--> statement-breakpoint
CREATE TABLE `purges` (
	`owner` text PRIMARY KEY,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `trial_items` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`on` text NOT NULL,
	`status` text NOT NULL
);
