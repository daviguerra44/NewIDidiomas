CREATE TABLE `academy_teacher_records` (
	`teacher_id` text PRIMARY KEY NOT NULL,
	`details` text DEFAULT '{}' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`teacher_id`) REFERENCES `academy_users`(`id`) ON UPDATE no action ON DELETE cascade
);
