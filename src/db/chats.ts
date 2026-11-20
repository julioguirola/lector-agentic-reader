import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db/db";
import {
  chats,
  chunks,
  documents,
  messageChunks,
  messages,
} from "@/db/schema";
import { embed } from "@/lib/embedder";

const MAX_SEARCH_RESULTS = 15;

export type ChunkReference = {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  content: string;
  isPrimary: boolean;
};

export type ChatMessageWithChunks = {
  id: string;
  question: string;
  answer: string;
  createdAt: Date;
  chunks: ChunkReference[];
};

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
      .where(and(eq(chats.userId, userId), isNull(chats.databaseId)))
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
    const rows = await db
      .select({
        id: messages.id,
        question: messages.question,
        answer: messages.answer,
        createdAt: messages.createdAt,
        chunkId: messageChunks.chunkId,
        chunkDocumentId: chunks.id,
        documentName: documents.nombre,
        chunkIndex: chunks.chunkIndex,
        chunkContent: chunks.content,
        chunkIsPrimary: messageChunks.isPrimary,
      })
      .from(messages)
      .leftJoin(messageChunks, eq(messageChunks.messageId, messages.id))
      .leftJoin(chunks, eq(chunks.id, messageChunks.chunkId))
      .leftJoin(documents, eq(documents.id, chunks.documentId))
      .where(eq(messages.chatId, chatId))
      .orderBy(asc(messages.createdAt), asc(chunks.chunkIndex));

    const byMessage = new Map<string, ChatMessageWithChunks>();
    for (const row of rows) {
      let message = byMessage.get(row.id);
      if (!message) {
        message = {
          id: row.id,
          question: row.question,
          answer: row.answer,
          createdAt: row.createdAt,
          chunks: [],
        };
        byMessage.set(row.id, message);
      }
      if (row.chunkId) {
        message.chunks.push({
          id: String(row.chunkId),
          documentId: String(row.chunkDocumentId!),
          documentName: row.documentName!,
          chunkIndex: row.chunkIndex!,
          content: row.chunkContent!,
          isPrimary: row.chunkIsPrimary ?? false,
        });
      }
    }

    return [...byMessage.values()];
  }

  static async addQAMessage(
    chatId: string,
    question: string,
    answer: string,
    chunks: ChunkReference[],
  ) {
    const [message] = await db
      .insert(messages)
      .values({ chatId, question, answer })
      .returning({
        id: messages.id,
        question: messages.question,
        answer: messages.answer,
        createdAt: messages.createdAt,
      });

    if (chunks.length) {
      await db.insert(messageChunks).values(
        chunks.map((chunk) => ({
          messageId: message.id,
          chunkId: BigInt(chunk.id),
          isPrimary: chunk.isPrimary,
        })),
      );
    }

    await db
      .update(chats)
      .set({ updatedAt: new Date() })
      .where(eq(chats.id, chatId));

    return {
      id: message.id,
      question: message.question,
      answer: message.answer,
      createdAt: message.createdAt,
      chunks,
    };
  }

  static async findContext(
    question: string,
    userId: string,
  ): Promise<{ context: string; chunks: ChunkReference[] }> {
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
      return {
        context: "No relevant document context was found.",
        chunks: [],
      };
    }

    const nearestKeys = new Set<string>(
      nearest.map((result) => `${result.documentId}:${result.chunkIndex}`),
    );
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
        id: chunks.id,
        documentId: chunks.documentId,
        documentName: documents.nombre,
        chunkIndex: chunks.chunkIndex,
        content: chunks.content,
      })
      .from(chunks)
      .innerJoin(documents, eq(chunks.documentId, documents.id))
      .where(and(eq(documents.userId, userId), or(...contextConditions)))
      .orderBy(asc(documents.nombre), asc(chunks.chunkIndex));

    const chunksResult: ChunkReference[] = contextRows.map((row) => ({
      id: String(row.id),
      documentId: row.documentId,
      documentName: row.documentName,
      chunkIndex: row.chunkIndex,
      content: row.content,
      isPrimary: nearestKeys.has(`${row.documentId}:${row.chunkIndex}`),
    }));

    return {
      context: chunksResult
        .map(
          (row) =>
            `[Document: ${row.documentName}, section ${row.chunkIndex + 1}]\n${row.content}`,
        )
        .join("\n\n"),
      chunks: chunksResult,
    };
  }
}
