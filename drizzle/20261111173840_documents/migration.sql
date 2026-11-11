CREATE TABLE
	"documents" (
		"id" UUID PRIMARY KEY DEFAULT gen_random_uuid (),
		"nombre" VARCHAR NOT NULL,
		"mime_type" VARCHAR NOT NULL,
		"user_id" UUID NOT NULL
	);

--> statement-breakpoint
ALTER TABLE "documents"
ADD CONSTRAINT "documents_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id");