CREATE TABLE "data_bases_messages_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"message_id" uuid NOT NULL,
	"step_number" integer NOT NULL,
	"step_type" varchar NOT NULL,
	"message" text NOT NULL,
	"sql" text,
	"row_count" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "data_bases_messages_steps_message_id_idx" ON "data_bases_messages_steps" ("message_id");--> statement-breakpoint
CREATE INDEX "data_bases_messages_steps_message_id_step_number_idx" ON "data_bases_messages_steps" ("message_id","step_number");--> statement-breakpoint
ALTER TABLE "data_bases_messages_steps" ADD CONSTRAINT "data_bases_messages_steps_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE;