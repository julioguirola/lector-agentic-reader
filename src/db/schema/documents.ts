import { pgTable, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { users } from "./users";

export const documents = pgTable(
  "documents",
  {
    id: uuid().defaultRandom().primaryKey(),
    nombre: varchar("nombre").notNull(),
    mimeType: varchar("mime_type").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
  },
  (table) => [unique().on(table.nombre)],
);
