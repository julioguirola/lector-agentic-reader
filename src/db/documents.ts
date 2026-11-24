import { and, count, desc, eq, sql } from "drizzle-orm";

import { db } from "@/db/db";
import { documents, chunks } from "@/db/schema";
import { embed } from "@/lib/embedder";

export type DocumentSummary = {
  id: string;
  nombre: string;
  mimeType: string;
  content: string | null;
  chunks: number;
  processedChunks: number;
  processedPercentage: number;
};

export class DocumentRepository {
  private static readonly EMBEDDING_BATCH_SIZE = parseInt(
    process.env.EMBEDDING_BATCH_SIZE!,
  );

  static async existsByNameAndUser(nombre: string, userId: string) {
    const [document] = await db
      .select({ id: documents.id })
      .from(documents)
      .where(and(eq(documents.nombre, nombre), eq(documents.userId, userId)))
      .limit(1);

    return Boolean(document);
  }

  static async createDocument(data: {
    nombre: string;
    mimeType: string;
    content: string | null;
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

  static async updateChunkEmbedding(
    chunkId: bigint,
    embedding: number[],
  ) {
    await db
      .update(chunks)
      .set({ embedding })
      .where(eq(chunks.id, chunkId));
  }

  static async processEmbeddings(documentId: string, userId: string) {
    const pendingChunks = await db
      .select({
        id: chunks.id,
        content: chunks.content,
      })
      .from(chunks)
      .innerJoin(documents, eq(chunks.documentId, documents.id))
      .where(
        and(
          eq(chunks.documentId, documentId),
          eq(documents.userId, userId),
          sql`${chunks.embedding} IS NULL`,
        ),
      )
      .orderBy(chunks.chunkIndex);

    for (
      let start = 0;
      start < pendingChunks.length;
      start += DocumentRepository.EMBEDDING_BATCH_SIZE
    ) {
      const batch = pendingChunks.slice(
        start,
        start + DocumentRepository.EMBEDDING_BATCH_SIZE,
      );
      const embeddings = await embed(batch.map((chunk) => chunk.content));

      for (const [index, chunk] of batch.entries()) {
        await db
          .update(chunks)
          .set({ embedding: embeddings[index] })
          .where(eq(chunks.id, chunk.id));
      }
    }

    return pendingChunks.length;
  }

  static async listByUser(userId: string) {
    const rows = await db
      .select({
        id: documents.id,
        nombre: documents.nombre,
        mimeType: documents.mimeType,
        content: documents.content,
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
        content: row.content ?? null,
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
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
  }
}
