CREATE TABLE `day_marks` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_day_marks_user_date_kind` ON `day_marks` (`user_id`,`date`,`kind`);--> statement-breakpoint
CREATE TABLE `food_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`custom_food_id` text NOT NULL,
	`source` text NOT NULL,
	`external_id` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_food_sources_user_ref` ON `food_sources` (`user_id`,`source`,`external_id`);--> statement-breakpoint
CREATE INDEX `idx_food_sources_food` ON `food_sources` (`custom_food_id`);--> statement-breakpoint
CREATE TABLE `injuries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`region` text NOT NULL,
	`side` text,
	`started_on` text NOT NULL,
	`pain` integer NOT NULL,
	`triggers` text,
	`notes` text,
	`resolved_on` text,
	`resolution` text,
	`adaptations` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_injuries_user` ON `injuries` (`user_id`);--> statement-breakpoint
CREATE TABLE `injury_updates` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`injury_id` text NOT NULL,
	`date` text NOT NULL,
	`trend` text NOT NULL,
	`pain` integer,
	`note` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_injury_updates_injury` ON `injury_updates` (`injury_id`);--> statement-breakpoint
ALTER TABLE `food_logs` ADD `unit_g` real;--> statement-breakpoint
ALTER TABLE `progress_photos` ADD `byte_size` integer;--> statement-breakpoint
ALTER TABLE `recipe_items` ADD `unit_g` real;--> statement-breakpoint
ALTER TABLE `saved_meal_items` ADD `unit_g` real;