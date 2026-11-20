import {
  index,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { users } from "./users";

export const dataBases = pgTable(
  "data_bases",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name"),
    urlEncrypted: varchar("url_encrypted").notNull(),
    connectedAt: timestamp("connected_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("data_bases_user_id_idx").on(table.userId),
    index("data_bases_user_id_updated_at_idx").on(
      table.userId,
      table.updatedAt,
    ),
  ],
);
