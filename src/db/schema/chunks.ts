import {
  pgTable,
  uuid,
  bigserial,
  integer,
  text,
  vector,
  unique,
} from "drizzle-orm/pg-core";
import { documents } from "./documents";

export const chunks = pgTable(
  "chunks",
  {
    id: bigserial("id", { mode: "bigint" }).primaryKey(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 2000 }),
  },
  (table) => [unique().on(table.documentId, table.chunkIndex)],
);
