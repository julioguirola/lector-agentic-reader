import { and, desc, eq } from "drizzle-orm";

import { db } from "@/db/db";
import { documents, chunks } from "@/db/schema";

export class DocumentRepository {
  static async createDocument(data: {
    nombre: string;
    mimeType: string;
    userId: string;
  }) {
    const [document] = await db.insert(documents).values(data).returning();
    return document;
  }

  static async createChunks(
    data: {
      documentId: string;
      chunkIndex: number;
      content: string;
    }[],
  ) {
    if (!data.length) {
      return [];
    }
    return await db.insert(chunks).values(data).returning();
  }

  static async listByUser(userId: string) {
    return db
      .select()
      .from(documents)
      .where(eq(documents.userId, userId))
      .orderBy(desc(documents.id));
  }

  static async deleteByIdAndUser(documentId: string, userId: string) {
    await db
      .delete(documents)
      .where(
        and(
          eq(documents.id, documentId),
          eq(documents.userId, userId),
        ),
      );
  }
}
