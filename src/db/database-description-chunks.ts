import { and, eq } from "drizzle-orm";

import { db } from "@/db/db";
import {
  databaseDescriptionChunks,
  dataBases,
} from "@/db/schema";
import { embed } from "@/lib/embedder";

export type DatabaseDescriptionChunkReference = {
  id: string;
  dataBaseId: string;
  chunkIndex: number;
  content: string;
};

export class DataBaseDescriptionChunkRepository {
  static async createChunks(
    data: {
      dataBaseId: string;
      chunkIndex: number;
      content: string;
    }[],
  ) {
    if (!data.length) {
      return [];
    }
    // First insert chunks without embeddings
    const inserted = await db
      .insert(databaseDescriptionChunks)
      .values(
        data.map((d) => ({
          dataBaseId: d.dataBaseId,
          chunkIndex: d.chunkIndex,
          content: d.content,
        })),
      )
      .returning({
        id: databaseDescriptionChunks.id,
        content: databaseDescriptionChunks.content,
      });

    // Then generate embeddings and update
    const embeddings = await embed(
      inserted.map((chunk) => chunk.content),
      "passage",
    );

    for (const [index, chunk] of inserted.entries()) {
      await db
        .update(databaseDescriptionChunks)
        .set({ embedding: embeddings[index] })
        .where(eq(databaseDescriptionChunks.id, chunk.id));
    }

    return inserted;
  }

  static async findByDataBaseIdAndUser(
    dataBaseId: string,
    userId: string,
  ) {
    const rows = await db
      .select({
        id: databaseDescriptionChunks.id,
        dataBaseId: databaseDescriptionChunks.dataBaseId,
        chunkIndex: databaseDescriptionChunks.chunkIndex,
        content: databaseDescriptionChunks.content,
      })
      .from(databaseDescriptionChunks)
      .innerJoin(dataBases, eq(databaseDescriptionChunks.dataBaseId, dataBases.id))
      .where(
        and(
          eq(databaseDescriptionChunks.dataBaseId, dataBaseId),
          eq(dataBases.userId, userId),
        ),
      )
      .orderBy(databaseDescriptionChunks.chunkIndex);

    return rows;
  }

  static async deleteByDataBaseId(dataBaseId: string) {
    await db
      .delete(databaseDescriptionChunks)
      .where(eq(databaseDescriptionChunks.dataBaseId, dataBaseId));
  }
}
