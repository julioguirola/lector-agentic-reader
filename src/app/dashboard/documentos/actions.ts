"use server";

import { db } from "@/db/db";
import { documents } from "@/db/schema";
import { getSession } from "@/lib/auth/session";
import { processAndStoreDocument } from "@/lib/document-processing";
import { logger } from "@/lib/logger";
import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";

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
    logger.error({ err: error }, "error subiendo documento");
    return {
      error:
        error instanceof Error
          ? error.message
          : "Unexpected error while processing the document",
    };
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
