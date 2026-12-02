CREATE TABLE "dismissals" (
	"title_id" integer PRIMARY KEY NOT NULL,
	"dismissed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "friend_recs" (
	"id" serial PRIMARY KEY NOT NULL,
	"title_id" integer NOT NULL,
	"friend_name" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"ip_hash" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "recommendations" (
	"id" serial PRIMARY KEY NOT NULL,
	"title_id" integer NOT NULL,
	"rank" integer NOT NULL,
	"score" real NOT NULL,
	"reason" text NOT NULL,
	"signals" jsonb NOT NULL,
	"batch_id" text NOT NULL,
	"generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"added" integer DEFAULT 0 NOT NULL,
	"skipped" integer DEFAULT 0 NOT NULL,
	"unmatched" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "titles" (
	"id" serial PRIMARY KEY NOT NULL,
	"tmdb_id" integer NOT NULL,
	"media_type" text NOT NULL,
	"name" text NOT NULL,
	"year" integer,
	"overview" text,
	"poster_path" text,
	"genres" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"people" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"runtime" integer,
	"seasons" integer,
	"vote_average" real,
	"vote_count" integer,
	"providers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"details_fetched_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watches" (
	"id" serial PRIMARY KEY NOT NULL,
	"title_id" integer NOT NULL,
	"source" text NOT NULL,
	"rating" real,
	"liked" boolean DEFAULT false NOT NULL,
	"watched_on" date,
	"rewatch" boolean DEFAULT false NOT NULL,
	"review" text,
	"external_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watchlist" (
	"id" serial PRIMARY KEY NOT NULL,
	"title_id" integer NOT NULL,
	"source" text NOT NULL,
	"added_on" date
);
--> statement-breakpoint
ALTER TABLE "dismissals" ADD CONSTRAINT "dismissals_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_recs" ADD CONSTRAINT "friend_recs_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recommendations" ADD CONSTRAINT "recommendations_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watches" ADD CONSTRAINT "watches_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "friend_recs_status_idx" ON "friend_recs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "friend_recs_ip_idx" ON "friend_recs" USING btree ("ip_hash");--> statement-breakpoint
CREATE INDEX "recs_batch_idx" ON "recommendations" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "recs_title_idx" ON "recommendations" USING btree ("title_id");--> statement-breakpoint
CREATE UNIQUE INDEX "titles_tmdb_uq" ON "titles" USING btree ("tmdb_id","media_type");--> statement-breakpoint
CREATE UNIQUE INDEX "watches_source_ext_uq" ON "watches" USING btree ("source","external_id");--> statement-breakpoint
CREATE INDEX "watches_title_idx" ON "watches" USING btree ("title_id");--> statement-breakpoint
CREATE UNIQUE INDEX "watchlist_title_source_uq" ON "watchlist" USING btree ("title_id","source");