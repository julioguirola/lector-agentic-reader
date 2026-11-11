import { db } from "@/db/db";
import { users, sessions } from "@/db/schema";
import { eq } from "drizzle-orm";

export class UserRepository {
  static async findByEmail(email: string) {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user ?? null;
  }

  static async findById(id: string) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user ?? null;
  }

  static async createUser(data: {
    googleId: string;
    email: string;
    verifiedEmail: boolean;
    name: string | null;
    givenName: string | null;
    familyName: string | null;
    picture: string | null;
  }) {
    const [user] = await db.insert(users).values(data).returning();
    return user;
  }

  static async createSession(data: {
    userId: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }) {
    const [session] = await db.insert(sessions).values(data).returning();
    return session;
  }
}
