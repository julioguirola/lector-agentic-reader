ALTER TABLE "documents" DROP CONSTRAINT "documents_nombre_unique";--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_user_nombre_unique" UNIQUE("user_id","nombre");