"use server";

import { getSession } from "@/lib/auth/session";
import { DocumentRepository } from "@/db/documents";
import { DataBaseRepository } from "@/db/data-bases";
import { revalidatePath } from "next/cache";
import { logger } from "@/lib/logger";

export type ItemType = "document" | "database";

export async function deleteKnowledgeBaseItem(
  _prevState: unknown,
  formData: FormData,
) {
  const session = await getSession();
  if (!session) {
    return { error: "Your session has expired. Please log in again." };
  }

  const id = formData.get("id") as string;
  const type = formData.get("type") as ItemType;

  if (!id || !type) {
    return { error: "Invalid request." };
  }

  try {
    if (type === "document") {
      await DocumentRepository.deleteByIdAndUser(id, session.userId);
    } else {
      await DataBaseRepository.deleteByIdAndUser(id, session.userId);
    }
    revalidatePath("/dashboard/settings");
    return { success: true };
  } catch (error) {
    logger.error({ error, type, id }, "Failed to delete knowledge base item");
    return { error: "Failed to delete item" };
  }
}
