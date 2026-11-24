import { pgTable, unique, uuid, varchar, text } from "drizzle-orm/pg-core";
import { users } from "./users";

export const documents = pgTable(
  "documents",
  {
    id: uuid().defaultRandom().primaryKey(),
    nombre: varchar("nombre").notNull(),
    mimeType: varchar("mime_type").notNull(),
    content: text("content"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
  },
  (table) => [unique("documents_user_nombre_unique").on(table.userId, table.nombre)],
);
