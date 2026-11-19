CREATE TABLE "message_chunks" (
	"message_id" uuid,
	"chunk_id" bigint,
	CONSTRAINT "message_chunks_pkey" PRIMARY KEY("message_id","chunk_id")
);
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "question" text NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "answer" text NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" DROP COLUMN "role";--> statement-breakpoint
ALTER TABLE "messages" DROP COLUMN "content";--> statement-breakpoint
ALTER TABLE "message_chunks" ADD CONSTRAINT "message_chunks_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "message_chunks" ADD CONSTRAINT "message_chunks_chunk_id_chunks_id_fkey" FOREIGN KEY ("chunk_id") REFERENCES "chunks"("id") ON DELETE CASCADE;