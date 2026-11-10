CREATE TABLE
	"users" (
		"id" UUID PRIMARY KEY DEFAULT gen_random_uuid (),
		"google_id" VARCHAR,
		"email" VARCHAR,
		"verified_email" BOOLEAN,
		"name" VARCHAR,
		"given_name" VARCHAR,
		"family_name" VARCHAR,
		"picture" VARCHAR
	);