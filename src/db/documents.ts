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
}
