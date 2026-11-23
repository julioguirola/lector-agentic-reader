CREATE TABLE
	"database_description_chunks" (
		"id" bigserial PRIMARY KEY,
		"data_base_id" UUID NOT NULL,
		"chunk_index" INTEGER NOT NULL,
		"content" TEXT NOT NULL,
		"embedding" vector (2000),
		CONSTRAINT "database_description_chunks_data_base_id_chunk_index_unique" UNIQUE ("data_base_id", "chunk_index")
	);

--> statement-breakpoint
ALTER TABLE "documents"
ADD COLUMN "content" TEXT;

--> statement-breakpoint
ALTER TABLE "database_description_chunks"
ADD CONSTRAINT "database_description_chunks_data_base_id_data_bases_id_fkey" FOREIGN KEY ("data_base_id") REFERENCES "data_bases" ("id") ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS database_description_chunks_embedding_hnsw_idx ON database_description_chunks USING hnsw (embedding vector_cosine_ops);