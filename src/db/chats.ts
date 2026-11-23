import { and, asc, desc, eq, isNull, or, sql } from "drizzle-orm";

import { db } from "@/db/db";
import {
  chats,
  chunks,
  documents,
  messageChunks,
  messages,
  databaseDescriptionChunks,
  dataBases,
} from "@/db/schema";
import { embed } from "@/lib/embedder";
import { DataBaseDescriptionChunkRepository } from "./database-description-chunks";

const MAX_SEARCH_RESULTS = 15;

export type ChunkReference = {
  id: string;
  documentId: string;
  documentName: string;
  chunkIndex: number;
  content: string;
  isPrimary: boolean;
};

export type DatabaseReference = {
  id: string;
  name: string | null;
  description: string;
};

export type ChatMessageWithChunks = {
  id: string;
  question: string;
  answer: string;
  createdAt: Date;
  chartData: Record<string, unknown> | undefined;
  tableData: Record<string, unknown>[] | undefined;
  sql: string | undefined;
  rows: Record<string, unknown>[] | undefined;
  rowCount: number | undefined;
  source: string | undefined;
  databaseName: string | null;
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
        chartData: messages.chartData,
        tableData: messages.tableData,
        sql: messages.sql,
        rows: messages.rows,
        rowCount: messages.rowCount,
        source: messages.source,
        databaseName: messages.databaseName,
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
          chartData: row.chartData as Record<string, unknown> | undefined,
          tableData: row.tableData as Record<string, unknown>[] | undefined,
          sql: row.sql ?? undefined,
          rows: row.rows as Record<string, unknown>[] | undefined,
          rowCount: row.rowCount ?? undefined,
          source: row.source ?? undefined,
          databaseName: row.databaseName ?? null,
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
    structuredData?: {
      chartData?: Record<string, unknown> | null;
      tableData?: Record<string, unknown>[] | null;
      sql?: string | null;
      rows?: Record<string, unknown>[] | null;
      rowCount?: number | null;
      source?: string | null;
      databaseName?: string | null;
    },
  ) {
    const [message] = await db
      .insert(messages)
      .values({
        chatId,
        question,
        answer,
        chartData: structuredData?.chartData ?? null,
        tableData: structuredData?.tableData ?? null,
        sql: structuredData?.sql ?? null,
        rows: structuredData?.rows ?? null,
        rowCount: structuredData?.rowCount ?? null,
        source: structuredData?.source ?? null,
        databaseName: structuredData?.databaseName ?? null,
      })
      .returning({
        id: messages.id,
        question: messages.question,
        answer: messages.answer,
        createdAt: messages.createdAt,
        chartData: messages.chartData,
        tableData: messages.tableData,
        sql: messages.sql,
        rows: messages.rows,
        rowCount: messages.rowCount,
        source: messages.source,
        databaseName: messages.databaseName,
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
      chartData: message.chartData as Record<string, unknown> | null,
      tableData: message.tableData as Record<string, unknown>[] | null,
      sql: message.sql,
      rows: message.rows as Record<string, unknown>[] | null,
      rowCount: message.rowCount,
      source: message.source,
      databaseName: message.databaseName,
      chunks,
    };
  }

  /**
   * Unified context search: finds top 2 documents and top 1 database using
   * vector similarity, then returns the full content of those documents
   * and the database reference.
   */
  static async findUnifiedContext(
    question: string,
    userId: string,
  ): Promise<{
    documents: Array<{
      id: string;
      nombre: string;
      content: string;
    }>;
    databases: DatabaseReference[];
    chunks: ChunkReference[];
  }> {
    const questionEmbedding = await embed(question, "query");
    const vector = JSON.stringify(questionEmbedding);
    const distance = sql<number>`${chunks.embedding} <=> ${vector}::vector`;

    // Search document chunks
    const nearestDocChunks = await db
      .select({
        documentId: chunks.documentId,
        documentName: documents.nombre,
        chunkIndex: chunks.chunkIndex,
        distance,
      })
      .from(chunks)
      .innerJoin(documents, eq(chunks.documentId, documents.id))
      .where(
        and(
          eq(documents.userId, userId),
          sql`${chunks.embedding} IS NOT NULL`,
        ),
      )
      .orderBy(distance)
      .limit(MAX_SEARCH_RESULTS);

    // Find the top 2 distinct documents
    const seenDocIds = new Set<string>();
    const topDocIds: string[] = [];
    for (const result of nearestDocChunks) {
      if (!seenDocIds.has(result.documentId)) {
        seenDocIds.add(result.documentId);
        topDocIds.push(result.documentId);
        if (topDocIds.length >= 2) break;
      }
    }

    // Search database description chunks
    const dbDistance = sql<number>`${databaseDescriptionChunks.embedding} <=> ${vector}::vector`;
    const nearestDbChunks = await db
      .select({
        dataBaseId: databaseDescriptionChunks.dataBaseId,
        distance: dbDistance,
      })
      .from(databaseDescriptionChunks)
      .innerJoin(
        dataBases,
        eq(databaseDescriptionChunks.dataBaseId, dataBases.id),
      )
      .where(
        and(
          eq(dataBases.userId, userId),
          sql`${databaseDescriptionChunks.embedding} IS NOT NULL`,
        ),
      )
      .orderBy(dbDistance)
      .limit(MAX_SEARCH_RESULTS);

    // Find the top 1 distinct database
    const seenDbIds = new Set<string>();
    const topDbIds: string[] = [];
    for (const result of nearestDbChunks) {
      if (!seenDbIds.has(result.dataBaseId)) {
        seenDbIds.add(result.dataBaseId);
        topDbIds.push(result.dataBaseId);
        if (topDbIds.length >= 1) break;
      }
    }

    // Fetch full content of top documents
    const documentsResult: Array<{
      id: string;
      nombre: string;
      content: string;
    }> = [];

    if (topDocIds.length > 0) {
      const docRows = await db
        .select({
          id: documents.id,
          nombre: documents.nombre,
          content: documents.content,
        })
        .from(documents)
        .where(
          and(
            eq(documents.userId, userId),
            or(...topDocIds.map((id) => eq(documents.id, id))),
          ),
        );

      for (const row of docRows) {
        if (row.content) {
          documentsResult.push({
            id: row.id,
            nombre: row.nombre,
            content: row.content,
          });
        }
      }
    }

    // Fetch database references for top databases
    const databasesResult: DatabaseReference[] = [];

    if (topDbIds.length > 0) {
      const dbRows = await db
        .select({
          id: dataBases.id,
          name: dataBases.name,
        })
        .from(dataBases)
        .where(
          and(
            eq(dataBases.userId, userId),
            or(...topDbIds.map((id) => eq(dataBases.id, id))),
          ),
        );

      // Build description from chunks
      for (const row of dbRows) {
        const dbChunks = await DataBaseDescriptionChunkRepository.findByDataBaseIdAndUser(
          row.id,
          userId,
        );
        const description = dbChunks.map((c) => c.content).join("\n");
        databasesResult.push({
          id: row.id,
          name: row.name,
          description,
        });
      }
    }

    // Build chunk references for the found documents
    const chunksResult: ChunkReference[] = [];
    if (topDocIds.length > 0) {
      const contextConditions = topDocIds.map((docId) =>
        eq(chunks.documentId, docId),
      );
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
        .where(
          and(
            eq(documents.userId, userId),
            or(...contextConditions),
          ),
        )
        .orderBy(asc(documents.nombre), asc(chunks.chunkIndex));

      chunksResult.push(...contextRows.map((row) => ({
        id: String(row.id),
        documentId: row.documentId,
        documentName: row.documentName,
        chunkIndex: row.chunkIndex,
        content: row.content,
        isPrimary: true,
      })));
    }

    return {
      documents: documentsResult,
      databases: databasesResult,
      chunks: chunksResult,
    };
  }
}
