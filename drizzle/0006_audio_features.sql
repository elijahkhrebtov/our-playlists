CREATE TABLE "audio_features" (
	"track_id" uuid PRIMARY KEY NOT NULL,
	"features" jsonb NOT NULL,
	"matched_by" text NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audio_features" ADD CONSTRAINT "audio_features_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE cascade ON UPDATE no action;