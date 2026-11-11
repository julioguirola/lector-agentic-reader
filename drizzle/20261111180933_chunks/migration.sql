CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE
	"chunks" (
		"id" bigserial PRIMARY KEY,
		"document_id" UUID NOT NULL,
		"chunk_index" INTEGER NOT NULL,
		"content" TEXT NOT NULL,
		"embedding" vector (2000),
		CONSTRAINT "chunks_document_id_chunk_index_unique" UNIQUE ("document_id", "chunk_index")
	);

--> statement-breakpoint
ALTER TABLE "chunks"
ADD CONSTRAINT "chunks_document_id_documents_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents" ("id") ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS chunks_embedding_hnsw_idx ON chunks USING hnsw (embedding vector_cosine_ops);