"use server";

import { db } from "@/db/db";
import { documents } from "@/db/schema";
import { getSession } from "@/lib/auth/session";
import { processAndStoreDocument } from "@/lib/document-processing";
import { logger } from "@/lib/logger";
import { revalidatePath } from "next/cache";
import { and, desc, DrizzleQueryError, eq } from "drizzle-orm";
import { DatabaseError } from "pg";

export async function uploadDocument(_prevState: unknown, formData: FormData) {
  const session = await getSession();
  if (!session) {
    return { error: "Invalid session, please log in again" };
  }

  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) {
    return { error: "No file selected" };
  }
  if (!(file instanceof File)) {
    return { error: "Invalid file data" };
  }

  try {
    const result = await processAndStoreDocument(file, session.userId);
    revalidatePath("/dashboard/documentos");
    return {
      success: true,
      message: `Document "${result.nombre}" processed (${result.chunks} fragments)`,
    };
  } catch (error) {
    if (
      error instanceof DrizzleQueryError &&
      error.cause instanceof DatabaseError
    ) {
      logger.error(JSON.stringify(error, null, 2));
      if (error.cause?.constraint === "documents_nombre_unique") {
        return {
          error: "File already uploaded",
        };
      }
      return {
        error: "Internal Server Error",
      };
    }
  }
}

export async function listUploadedDocuments(userId: string) {
  return db
    .select()
    .from(documents)
    .where(eq(documents.userId, userId))
    .orderBy(desc(documents.id));
}

export async function deleteUploadedDocument(
  documentId: string,
  userId: string,
) {
  const session = await getSession();
  if (!session) {
    throw new Error("Invalid session");
  }
  await db
    .delete(documents)
    .where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
  revalidatePath("/dashboard/documentos");
}
