import { db } from "@/db/db";
import { dataBases } from "@/db/schema";
import { and, desc, eq } from "drizzle-orm";

export type DataBaseSummary = {
  id: string;
  name: string | null;
  connectedAt: Date;
};

export class DataBaseRepository {
  static async listByUser(userId: string) {
    return db
      .select({
        id: dataBases.id,
        name: dataBases.name,
        connectedAt: dataBases.connectedAt,
      })
      .from(dataBases)
      .where(eq(dataBases.userId, userId))
      .orderBy(desc(dataBases.updatedAt));
  }

  static async findByIdAndUser(id: string, userId: string) {
    const [row] = await db
      .select({
        id: dataBases.id,
        userId: dataBases.userId,
        name: dataBases.name,
        urlEncrypted: dataBases.urlEncrypted,
      })
      .from(dataBases)
      .where(and(eq(dataBases.id, id), eq(dataBases.userId, userId)))
      .limit(1);

    return row ?? null;
  }

  static async create(data: {
    userId: string;
    name: string | null;
    urlEncrypted: string;
  }) {
    const [row] = await db
      .insert(dataBases)
      .values(data)
      .returning({
        id: dataBases.id,
        name: dataBases.name,
        connectedAt: dataBases.connectedAt,
      });
    return row;
  }

  static async deleteByIdAndUser(id: string, userId: string) {
    await db
      .delete(dataBases)
      .where(and(eq(dataBases.id, id), eq(dataBases.userId, userId)));
  }
}
