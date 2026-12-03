ALTER TABLE `academy_grades` ADD `report_card_id` text;--> statement-breakpoint
ALTER TABLE `academy_report_cards` ADD `period` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `academy_staff_tasks` ADD `report_period` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `academy_terms` ADD `calendar_groups` text;
--> statement-breakpoint
DROP INDEX IF EXISTS academy_report_cards_course_student;
--> statement-breakpoint
CREATE UNIQUE INDEX academy_report_cards_course_student_period ON academy_report_cards(course_id,student_id,period);
--> statement-breakpoint
UPDATE academy_grades SET report_card_id=(SELECT r.id FROM academy_report_cards r WHERE r.course_id=academy_grades.course_id AND r.student_id=academy_grades.student_id AND academy_grades.id=r.id||'-'||academy_grades.category) WHERE id LIKE 'rc-%';
--> statement-breakpoint
INSERT OR IGNORE INTO academy_grade_settings(category,label,max_score,weight,position,updated_at) VALUES('star_event','Star Event',10,1,7,datetime('now'));
