CREATE TABLE `academy_programs` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`language` text NOT NULL,
	`levels` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `academy_courses` ADD `program_id` text;--> statement-breakpoint
ALTER TABLE `academy_users` ADD `password_hash` text;