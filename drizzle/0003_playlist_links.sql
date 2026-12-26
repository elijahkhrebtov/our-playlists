ALTER TABLE "playlists" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "playlists" ADD COLUMN "cover" text;--> statement-breakpoint
ALTER TABLE "playlists" ADD CONSTRAINT "playlists_slug_unique" UNIQUE("slug");