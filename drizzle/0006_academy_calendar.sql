ALTER TABLE `academy_lessons` ADD `calendar_override` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE `academy_terms` ADD `calendar_moves` text DEFAULT '{}' NOT NULL;
