CREATE TABLE
	"sessions" (
		"id" UUID PRIMARY KEY DEFAULT gen_random_uuid (),
		"user_id" UUID NOT NULL,
		"logged_in_at" TIMESTAMP DEFAULT NOW() NOT NULL,
		"ip_address" VARCHAR,
		"user_agent" VARCHAR
	);

--> statement-breakpoint
ALTER TABLE "sessions"
ADD CONSTRAINT "sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id");