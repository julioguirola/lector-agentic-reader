"use server";

import { DocumentRepository } from "@/db/documents";
import { getSession } from "@/lib/auth/session";
import { processAndStoreDocument } from "@/lib/document-processing";
import { logger } from "@/lib/logger";
import { revalidatePath } from "next/cache";
import { DrizzleQueryError } from "drizzle-orm";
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
      if (error.cause?.constraint === "documents_user_nombre_unique") {
        return {
          error: "File already uploaded",
        };
      }
      return {
        error: "Internal Server Error",
      };
    }
    logger.error({ error }, "Failed to upload document");
    return { error: "Could not upload the document" };
  }
}

export async function deleteUploadedDocument(
  documentId: string,
) {
  const session = await getSession();
  if (!session) {
    throw new Error("Invalid session");
  }
  await DocumentRepository.deleteByIdAndUser(documentId, session.userId);
  revalidatePath("/dashboard/documentos");
}

export async function processDocumentEmbeddings(documentId: string) {
  const session = await getSession();
  if (!session) {
    return { error: "Invalid session, please log in again" };
  }

  try {
    const processedChunks = await DocumentRepository.processEmbeddings(
      documentId,
      session.userId,
    );
    revalidatePath("/dashboard/documentos");
    return { success: true, processedChunks };
  } catch (error) {
    logger.error(
      { error, documentId },
      "failed to process document embeddings",
    );
    return { error: "Could not process the document" };
  }
}
