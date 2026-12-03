CREATE INDEX `academy_assignments_course_idx` ON `academy_assignments` (`course_id`);--> statement-breakpoint
CREATE INDEX `academy_attendance_lesson_student_idx` ON `academy_attendance` (`lesson_id`,`student_id`);--> statement-breakpoint
CREATE INDEX `academy_enrollments_course_status_student_idx` ON `academy_enrollments` (`course_id`,`status`,`student_id`);--> statement-breakpoint
CREATE INDEX `academy_enrollments_student_status_course_idx` ON `academy_enrollments` (`student_id`,`status`,`course_id`);--> statement-breakpoint
CREATE INDEX `academy_lessons_course_sequence_idx` ON `academy_lessons` (`course_id`,`sequence`);--> statement-breakpoint
CREATE INDEX `academy_materials_course_idx` ON `academy_materials` (`course_id`);--> statement-breakpoint
CREATE INDEX `academy_submissions_assignment_student_idx` ON `academy_submissions` (`assignment_id`,`student_id`);