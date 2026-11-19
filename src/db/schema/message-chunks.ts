import { boolean, bigint, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";

import { chunks } from "./chunks";
import { messages } from "./messages";

export const messageChunks = pgTable(
  "message_chunks",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    chunkId: bigint("chunk_id", { mode: "bigint" })
      .notNull()
      .references(() => chunks.id, { onDelete: "cascade" }),
    isPrimary: boolean("is_primary").notNull().default(false),
  },
  (table) => [primaryKey({ columns: [table.messageId, table.chunkId] })],
);
