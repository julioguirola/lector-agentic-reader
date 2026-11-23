import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { chats } from "./chats";

export const messages = pgTable(
  "messages",
  {
    id: uuid().defaultRandom().primaryKey(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => chats.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    chartData: jsonb("chart_data"),
    tableData: jsonb("table_data"),
    sql: text("sql"),
    rows: jsonb("rows"),
    rowCount: integer("row_count"),
    source: text("source"),
    databaseName: text("database_name"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("messages_chat_id_created_at_idx").on(table.chatId, table.createdAt),
  ],
);
