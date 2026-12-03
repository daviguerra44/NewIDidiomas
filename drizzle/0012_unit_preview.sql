UPDATE academy_lesson_templates
SET title = replace(title, ' Review Class', ' Preview')
WHERE title GLOB 'Unit [0-9] Review Class' OR title = 'Unit 10 Review Class';
--> statement-breakpoint
UPDATE academy_lessons
SET title = replace(title, ' Review Class', ' Preview')
WHERE (title GLOB 'Unit [0-9] Review Class' OR title = 'Unit 10 Review Class')
  AND lesson_template_id IN (SELECT id FROM academy_lesson_templates WHERE title GLOB 'Unit * Preview');
