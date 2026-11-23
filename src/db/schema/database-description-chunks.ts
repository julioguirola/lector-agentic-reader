import {
  pgTable,
  uuid,
  bigserial,
  integer,
  text,
  vector,
  unique,
} from "drizzle-orm/pg-core";
import { dataBases } from "./data-bases";

export const databaseDescriptionChunks = pgTable(
  "database_description_chunks",
  {
    id: bigserial("id", { mode: "bigint" }).primaryKey(),
    dataBaseId: uuid("data_base_id")
      .notNull()
      .references(() => dataBases.id, { onDelete: "cascade" }),
    chunkIndex: integer("chunk_index").notNull(),
    content: text("content").notNull(),
    embedding: vector("embedding", { dimensions: 2000 }),
  },
  (table) => [unique().on(table.dataBaseId, table.chunkIndex)],
);
