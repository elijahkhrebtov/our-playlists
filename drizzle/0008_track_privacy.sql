CREATE TABLE "track_privacy" (
	"user_id" uuid NOT NULL,
	"track_id" uuid NOT NULL,
	"hide_like" boolean DEFAULT false NOT NULL,
	"hide_comments" boolean DEFAULT false NOT NULL,
	CONSTRAINT "track_privacy_user_id_track_id_pk" PRIMARY KEY("user_id","track_id")
);
--> statement-breakpoint
ALTER TABLE "track_privacy" ADD CONSTRAINT "track_privacy_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "track_privacy" ADD CONSTRAINT "track_privacy_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."tracks"("id") ON DELETE no action ON UPDATE no action;