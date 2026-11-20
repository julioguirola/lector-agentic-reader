CREATE TABLE
	"data_bases" (
		"id" UUID PRIMARY KEY DEFAULT gen_random_uuid (),
		"user_id" UUID NOT NULL,
		"name" VARCHAR,
		"url_encrypted" VARCHAR NOT NULL,
		"connected_at" TIMESTAMP DEFAULT NOW() NOT NULL,
		"updated_at" TIMESTAMP DEFAULT NOW() NOT NULL
	);

--> statement-breakpoint
CREATE INDEX "data_bases_user_id_idx" ON "data_bases" ("user_id");

--> statement-breakpoint
CREATE INDEX "data_bases_user_id_updated_at_idx" ON "data_bases" ("user_id", "updated_at");

--> statement-breakpoint
ALTER TABLE "data_bases"
ADD CONSTRAINT "data_bases_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE;