ALTER TABLE "messages" ADD COLUMN "chart_data" jsonb;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "table_data" jsonb;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "sql" text;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "rows" jsonb;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "row_count" integer;--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "source" text;