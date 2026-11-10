import { pgTable, uuid, varchar, boolean } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid().defaultRandom().primaryKey(),
  googleId: varchar("google_id"),
  email: varchar("email"),
  verifiedEmail: boolean("verified_email"),
  name: varchar("name"),
  givenName: varchar("given_name"),
  familyName: varchar("family_name"),
  picture: varchar("picture"),
});
