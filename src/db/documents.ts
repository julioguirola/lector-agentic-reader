import { and, count, desc, eq, sql } from "drizzle-orm";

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
    const rows = await db
      .select({
        id: documents.id,
        nombre: documents.nombre,
        mimeType: documents.mimeType,
        chunks: count(chunks.id),
        processedChunks: count(
          sql`CASE WHEN ${chunks.embedding} IS NOT NULL THEN 1 END`,
        ),
      })
      .from(documents)
      .leftJoin(chunks, eq(chunks.documentId, documents.id))
      .where(eq(documents.userId, userId))
      .groupBy(documents.id)
      .orderBy(desc(documents.id));

    return rows.map((row) => {
      const total = Number(row.chunks);
      const processed = Number(row.processedChunks);
      return {
        id: row.id,
        nombre: row.nombre,
        mimeType: row.mimeType,
        chunks: total,
        processedChunks: processed,
        processedPercentage:
          total === 0 ? 0 : Math.round((processed / total) * 100),
      };
    });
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
