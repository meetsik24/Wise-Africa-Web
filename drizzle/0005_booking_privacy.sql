ALTER TABLE "bookings" ADD COLUMN "view_token" varchar(64);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "submitted_contact" jsonb;