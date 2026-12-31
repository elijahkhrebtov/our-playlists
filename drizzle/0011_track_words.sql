CREATE TABLE "track_words" (
	"track_id" uuid PRIMARY KEY NOT NULL,
	"words" jsonb NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "track_words" ADD CONSTRAINT "track_words_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;