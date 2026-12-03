CREATE TABLE `academy_audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`action` text NOT NULL,
	`occurred_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `academy_audit_date_idx` ON `academy_audit` (`occurred_at`);--> statement-breakpoint
CREATE TABLE `academy_auth_limits` (
	`bucket` text PRIMARY KEY NOT NULL,
	`attempts` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `academy_auth_limits_expiry_idx` ON `academy_auth_limits` (`expires_at`);--> statement-breakpoint
CREATE TABLE `academy_sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `academy_sessions_user_idx` ON `academy_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `academy_sessions_expiry_idx` ON `academy_sessions` (`expires_at`);