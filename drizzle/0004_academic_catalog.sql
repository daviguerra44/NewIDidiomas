CREATE TABLE `academy_course_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`language` text DEFAULT 'Inglês' NOT NULL,
	`sequence` integer NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`lesson_count` integer DEFAULT 24 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `academy_course_templates_title_unique` ON `academy_course_templates` (`title`);
--> statement-breakpoint
CREATE TABLE `academy_lesson_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`course_template_id` text NOT NULL,
	`sequence` integer NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'class' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `academy_lesson_templates_course_sequence_unique` ON `academy_lesson_templates` (`course_template_id`,`sequence`);
--> statement-breakpoint
CREATE TABLE `academy_template_materials` (
	`id` text PRIMARY KEY NOT NULL,
	`course_template_id` text NOT NULL,
	`lesson_template_id` text,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`kind` text NOT NULL,
	`object_key` text,
	`external_url` text,
	`mime_type` text,
	`size_bytes` integer DEFAULT 0 NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `academy_courses` ADD `course_template_id` text;
--> statement-breakpoint
ALTER TABLE `academy_lessons` ADD `lesson_template_id` text;
