import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { messages } from "./messages";

export const dataBasesMessagesSteps = pgTable(
  "data_bases_messages_steps",
  {
    id: uuid().defaultRandom().primaryKey(),
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    stepNumber: integer("step_number").notNull(),
    stepType: varchar("step_type").notNull(),
    message: text("message").notNull(),
    sql: text("sql"),
    rows: jsonb("rows"),
    rowCount: integer("row_count"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("data_bases_messages_steps_message_id_idx").on(table.messageId),
    index(
      "data_bases_messages_steps_message_id_step_number_idx",
    ).on(table.messageId, table.stepNumber),
  ],
);
