import { index, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

import { dataBases } from "./data-bases";
import { users } from "./users";

export const chats = pgTable(
  "chats",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    databaseId: uuid("database_id").references(() => dataBases.id, {
      onDelete: "cascade",
    }),
    title: varchar("title").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("chats_user_id_updated_at_idx").on(table.userId, table.updatedAt),
    index("chats_database_id_idx").on(table.databaseId),
  ],
);
