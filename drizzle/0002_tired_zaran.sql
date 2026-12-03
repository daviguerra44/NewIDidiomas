CREATE TABLE `academy_assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`lesson_id` text,
	`title` text NOT NULL,
	`instructions` text DEFAULT '' NOT NULL,
	`due_at` text NOT NULL,
	`max_score` integer DEFAULT 10 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `academy_attendance` (
	`id` text PRIMARY KEY NOT NULL,
	`lesson_id` text NOT NULL,
	`student_id` text NOT NULL,
	`status` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`marked_by` text NOT NULL,
	`marked_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `academy_courses` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`title` text NOT NULL,
	`language` text DEFAULT 'Inglês' NOT NULL,
	`level` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`teacher_id` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text,
	`weekdays` text DEFAULT '[]' NOT NULL,
	`start_time` text NOT NULL,
	`duration_minutes` integer DEFAULT 60 NOT NULL,
	`room` text DEFAULT 'On-line' NOT NULL,
	`color` text DEFAULT 'crimson' NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `academy_courses_code_unique` ON `academy_courses` (`code`);--> statement-breakpoint
CREATE TABLE `academy_enrollments` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`student_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`joined_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `academy_evaluations` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`student_id` text NOT NULL,
	`period` text NOT NULL,
	`fluency` integer NOT NULL,
	`pronunciation` integer NOT NULL,
	`vocabulary` integer NOT NULL,
	`grammar` integer NOT NULL,
	`participation` integer NOT NULL,
	`homework` integer NOT NULL,
	`comment` text DEFAULT '' NOT NULL,
	`published_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `academy_grades` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`student_id` text NOT NULL,
	`category` text NOT NULL,
	`title` text NOT NULL,
	`score` integer NOT NULL,
	`max_score` integer DEFAULT 10 NOT NULL,
	`weight` integer DEFAULT 1 NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`graded_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `academy_lessons` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`scheduled_at` text NOT NULL,
	`duration_minutes` integer DEFAULT 60 NOT NULL,
	`sequence` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `academy_materials` (
	`id` text PRIMARY KEY NOT NULL,
	`course_id` text NOT NULL,
	`lesson_id` text,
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
CREATE TABLE `academy_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`assignment_id` text NOT NULL,
	`student_id` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`submitted_at` text,
	`score` integer,
	`feedback` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `academy_users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`avatar_url` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `academy_users_email_unique` ON `academy_users` (`email`);