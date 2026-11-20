ALTER TABLE "chats" ADD COLUMN "database_id" uuid;--> statement-breakpoint
CREATE INDEX "chats_database_id_idx" ON "chats" ("database_id");--> statement-breakpoint
ALTER TABLE "chats" ADD CONSTRAINT "chats_database_id_data_bases_id_fkey" FOREIGN KEY ("database_id") REFERENCES "data_bases"("id") ON DELETE CASCADE;