ALTER TABLE "courses" ADD COLUMN "invite_code" text;--> statement-breakpoint
UPDATE "courses" SET "invite_code" = upper(substr(md5(random()::text || "id"::text), 1, 8));--> statement-breakpoint
ALTER TABLE "courses" ALTER COLUMN "invite_code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_invite_code_unique" UNIQUE("invite_code");
