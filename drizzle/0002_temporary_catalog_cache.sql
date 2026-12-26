CREATE TABLE "spotify_cache" (
	"spotify_id" text PRIMARY KEY NOT NULL,
	"metadata" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "spotify_cache_expires_at_index" ON "spotify_cache" USING btree ("expires_at");