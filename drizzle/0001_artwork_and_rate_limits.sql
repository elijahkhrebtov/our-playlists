CREATE TABLE "provider_limits" (
	"provider" "provider" PRIMARY KEY NOT NULL,
	"retry_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tracks" ADD COLUMN "fallback_image" text;