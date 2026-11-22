import { db } from "@/db/db";
import {
  chats,
  dataBasesMessagesSteps,
  messages,
} from "@/db/schema";
import { and, asc, desc, eq } from "drizzle-orm";

export type DbMessageSummary = {
  id: string;
  question: string;
  answer: string;
  createdAt: Date;
};

export type DbMessageStep = {
  id: string;
  stepNumber: number;
  stepType: string;
  message: string;
  sql: string | null;
  rows: unknown | null;
  rowCount: number | null;
  createdAt: Date;
};

export class DataBaseMessageRepository {
  static async createChat(
    userId: string,
    title: string,
    databaseId?: string | null,
  ) {
    const [chat] = await db
      .insert(chats)
      .values({ userId, title: title.slice(0, 120) || "New chat", databaseId })
      .returning({ id: chats.id });
    return chat;
  }

  static async findOrCreateChatByDatabaseAndUser(
    userId: string,
    databaseId: string,
    databaseName: string | null,
  ) {
    const [existing] = await db
      .select({ id: chats.id })
      .from(chats)
      .where(
        and(
          eq(chats.userId, userId),
          eq(chats.databaseId, databaseId),
        ),
      )
      .orderBy(desc(chats.updatedAt))
      .limit(1);

    if (existing) {
      return existing;
    }

    const created = await this.createChat(
      userId,
      `Database: ${databaseName ?? "Unnamed database"}`,
      databaseId,
    );
    return created;
  }

  static async createMessage(
    chatId: string,
    question: string,
    answer: string,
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
    return message;
  }

  static async createStep(messageId: string, step: {
    stepNumber: number;
    stepType: string;
    message: string;
    sql?: string | null;
    rows?: Record<string, unknown>[] | null;
    rowCount?: number | null;
  }) {
    const [row] = await db
      .insert(dataBasesMessagesSteps)
      .values({
        messageId,
        stepNumber: step.stepNumber,
        stepType: step.stepType,
        message: step.message,
        sql: step.sql ?? null,
        rows: step.rows ?? null,
        rowCount: step.rowCount ?? null,
      })
      .returning({
        id: dataBasesMessagesSteps.id,
        stepNumber: dataBasesMessagesSteps.stepNumber,
        stepType: dataBasesMessagesSteps.stepType,
        message: dataBasesMessagesSteps.message,
        sql: dataBasesMessagesSteps.sql,
        rows: dataBasesMessagesSteps.rows,
        rowCount: dataBasesMessagesSteps.rowCount,
        createdAt: dataBasesMessagesSteps.createdAt,
      });
    return row;
  }

  static async listMessagesByChat(chatId: string) {
    const rows = await db
      .select({
        id: messages.id,
        question: messages.question,
        answer: messages.answer,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .where(eq(messages.chatId, chatId))
      .orderBy(asc(messages.createdAt));

    return rows;
  }

  static async listStepsByMessage(messageId: string) {
    const rows = await db
      .select({
        id: dataBasesMessagesSteps.id,
        stepNumber: dataBasesMessagesSteps.stepNumber,
        stepType: dataBasesMessagesSteps.stepType,
        message: dataBasesMessagesSteps.message,
        sql: dataBasesMessagesSteps.sql,
        rows: dataBasesMessagesSteps.rows,
        rowCount: dataBasesMessagesSteps.rowCount,
        createdAt: dataBasesMessagesSteps.createdAt,
      })
      .from(dataBasesMessagesSteps)
      .where(eq(dataBasesMessagesSteps.messageId, messageId))
      .orderBy(asc(dataBasesMessagesSteps.stepNumber));

    return rows;
  }
}
