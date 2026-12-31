ALTER TABLE "track_privacy" ADD COLUMN "show_like" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "track_privacy" ADD COLUMN "show_comments" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "track_privacy" ADD CONSTRAINT "like_visibility" CHECK (not ("track_privacy"."hide_like" and "track_privacy"."show_like"));--> statement-breakpoint
ALTER TABLE "track_privacy" ADD CONSTRAINT "comment_visibility" CHECK (not ("track_privacy"."hide_comments" and "track_privacy"."show_comments"));