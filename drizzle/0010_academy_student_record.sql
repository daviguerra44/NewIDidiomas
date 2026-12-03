CREATE TABLE `academy_student_records` (
	`student_id` text PRIMARY KEY NOT NULL,
	`details` text DEFAULT '{}' NOT NULL,
	`revision` integer DEFAULT 1 NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`student_id`) REFERENCES `academy_users`(`id`) ON UPDATE no action ON DELETE cascade
);
