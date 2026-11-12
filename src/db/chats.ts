import { and, asc, desc, eq, or, sql } from "drizzle-orm";

import { db } from "@/db/db";
import { chats, chunks, documents, messages } from "@/db/schema";
import { embed } from "@/lib/embedder";

const MAX_SEARCH_RESULTS = 15;

export class ChatRepository {
  static async listByUser(userId: string) {
    return db
      .select({
        id: chats.id,
        title: chats.title,
        createdAt: chats.createdAt,
        updatedAt: chats.updatedAt,
      })
      .from(chats)
      .where(eq(chats.userId, userId))
      .orderBy(desc(chats.updatedAt));
  }

  static async findByIdAndUser(chatId: string, userId: string) {
    const [chat] = await db
      .select({
        id: chats.id,
        title: chats.title,
        createdAt: chats.createdAt,
        updatedAt: chats.updatedAt,
      })
      .from(chats)
      .where(and(eq(chats.id, chatId), eq(chats.userId, userId)))
      .limit(1);

    return chat ?? null;
  }

  static async create(userId: string, title: string) {
    const [chat] = await db
      .insert(chats)
      .values({ userId, title: title.slice(0, 120) || "New chat" })
      .returning();
    return chat;
  }

  static async listMessages(chatId: string) {
    return db
      .select({
        id: messages.id,
        role: messages.role,
        content: messages.content,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(eq(messages.chatId, chatId))
      .orderBy(asc(messages.createdAt));
  }

  static async addMessage(
    chatId: string,
    role: "user" | "assistant",
    content: string,
  ) {
    const [message] = await db
      .insert(messages)
      .values({ chatId, role, content })
      .returning({
        id: messages.id,
        role: messages.role,
        content: messages.content,
        createdAt: messages.createdAt,
      });

    await db
      .update(chats)
      .set({ updatedAt: new Date() })
      .where(eq(chats.id, chatId));

    return message;
  }

  static async findContext(question: string, userId: string) {
    const questionEmbedding = await embed(question, "query");
    const vector = JSON.stringify(questionEmbedding);
    const distance = sql<number>`${chunks.embedding} <=> ${vector}::vector`;

    const nearest = await db
      .select({
        documentId: chunks.documentId,
        documentName: documents.nombre,
        chunkIndex: chunks.chunkIndex,
        distance,
      })
      .from(chunks)
      .innerJoin(documents, eq(chunks.documentId, documents.id))
      .where(
        and(eq(documents.userId, userId), sql`${chunks.embedding} IS NOT NULL`),
      )
      .orderBy(distance)
      .limit(MAX_SEARCH_RESULTS);

    if (!nearest.length) {
      return "No relevant document context was found.";
    }

    const contextKeys = new Set<string>(
      nearest.flatMap((result) =>
        [result.chunkIndex - 1, result.chunkIndex, result.chunkIndex + 1].map(
          (index) => `${result.documentId}:${index}`,
        ),
      ),
    );
    const contextConditions = [...contextKeys].map((key) => {
      const separator = key.lastIndexOf(":");
      const documentId = key.slice(0, separator);
      const chunkIndex = Number(key.slice(separator + 1));
      return and(
        eq(chunks.documentId, documentId),
        eq(chunks.chunkIndex, chunkIndex),
      );
    });

    const contextRows = await db
      .select({
        documentName: documents.nombre,
        chunkIndex: chunks.chunkIndex,
        content: chunks.content,
      })
      .from(chunks)
      .innerJoin(documents, eq(chunks.documentId, documents.id))
      .where(and(eq(documents.userId, userId), or(...contextConditions)))
      .orderBy(asc(documents.nombre), asc(chunks.chunkIndex));

    return contextRows
      .map(
        (row) =>
          `[Document: ${row.documentName}, section ${row.chunkIndex + 1}]\n${row.content}`,
      )
      .join("\n\n");
  }
}
