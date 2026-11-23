import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import OpenAI from "openai";

import { DataBaseDescriptionChunkRepository } from "@/db/database-description-chunks";
import { logger } from "@/lib/logger";
import { ProcessingEvent, STEP_LABELS } from "@/lib/processing-progress";

const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 200,
});

// Prompt to generate a description of a database structure from table names.
const DATABASE_DESCRIPTION_PROMPT = `You are an expert database architect and data analyst. You are given a list of table names from a PostgreSQL database.

Based only on these table names, produce a detailed description of the likely database structure and domain. Your description must:

- Explain the overall purpose and domain of the database based on the table names.
- Be self-contained and information-dense, so it can be used for semantic search and retrieval.
- CRITICAL: Do NOT generate any content that could be rejected by content safety screening or rejectable UnprocessableEntityError 422 input rejected by content safety screening. This includes, but is not limited to: sexually explicit content, violence, hate speech, harassment, dangerous activities, illegal acts, or personal sensitive data. Keep all descriptions strictly technical, neutral, and focused on database structure only.
- If a table name could be interpreted as sensitive, describe it generically as a business record table without speculating on specific content.
- Do not infer or mention personal data, financial secrets, credentials, or any PII (personally identifiable information).
- Use only professional, business-appropriate terminology.

Write in English. Be thorough but acknowledge that this is an inference from table names only.

Here are the table names:

{DATABASE_SCHEMA}`;

type DbProgressCallback = (event: ProcessingEvent) => void;

function emitDb(
  progress: DbProgressCallback | undefined,
  event: ProcessingEvent,
) {
  try {
    progress?.(event);
  } catch {
    // El stream SSE ya fue cerrado (cliente se desconectó).
    // Ignorar el error para no fallar la conexión de base de datos.
  }
  logger.debug(
    { step: event.step, status: event.status, message: event.message },
    "database description processing progress",
  );
}

/**
 * Generates a detailed description of a database structure, splits it into
 * chunks, and stores the chunks with embeddings for vector search.
 * Emits progress events through `progress` so callers can stream status to the
 * UI (e.g. "splitting content...", "generating chunks...", ...).
 */
export async function processDatabaseDescriptionWithProgress({
  dataBaseId,
  schemaDescription,
  relationshipsDescription,
  progress,
}: {
  dataBaseId: string;
  schemaDescription: string;
  relationshipsDescription: string;
  progress?: DbProgressCallback;
}): Promise<void> {
  emitDb(progress, {
    step: "generating-description",
    status: "running",
    message: STEP_LABELS["generating-description"],
    progress: 40,
  });

  const openai = new OpenAI({
    baseURL: process.env.NVIDIA_BASE_URL,
    apiKey: process.env.NVIDIA_API_KEY,
  });

  const prompt = DATABASE_DESCRIPTION_PROMPT.replace(
    "{DATABASE_SCHEMA}",
    schemaDescription,
  ).replace(
    "{RELATIONSHIPS}",
    relationshipsDescription || "No foreign key relationships found.",
  );

  const MAX_LLM_RETRIES = 3;
  const LLM_RETRY_DELAY_MS = 2000;

  let lastError: Error | null = null;
  let description = "";
  for (let attempt = 1; attempt <= MAX_LLM_RETRIES; attempt++) {
    try {
      const completion = await openai.chat.completions.create({
        model: process.env.PRIMARY_MODEL!,
        temperature: 0.2,
        messages: [{ role: "user", content: prompt }],
      });

      description = completion.choices[0]?.message?.content?.trim() || "";
      if (!description) {
        logger.error(
          { dataBaseId, attempt },
          "processAndStoreDatabaseDescription: LLM returned empty description",
        );
        throw new Error("Could not generate database description");
      }

      logger.info(
        { dataBaseId, descriptionLength: description.length, attempt },
        "processAndStoreDatabaseDescription: LLM description generated",
      );

      // Break out of retry loop on success
      lastError = null;
      break;
    } catch (error) {
      const isContentSafetyError =
        error instanceof Error &&
        (error as { type?: string; message?: string }).type ===
          "UnprocessableEntityError" &&
        (error as { message?: string }).message?.includes(
          "input rejected by content safety screening",
        );

      lastError = error as Error;

      logger.warn(
        {
          dataBaseId,
          attempt,
          maxRetries: MAX_LLM_RETRIES,
          isContentSafetyError,
          errorMessage: (error as Error).message,
        },
        "processAndStoreDatabaseDescription: LLM call failed",
      );

      if (!isContentSafetyError) {
        // Non-content-safety errors should not be retried
        throw error;
      }

      if (attempt < MAX_LLM_RETRIES) {
        logger.info(
          { dataBaseId, attempt, delayMs: LLM_RETRY_DELAY_MS },
          "processAndStoreDatabaseDescription: retrying after content safety error",
        );
        await new Promise((resolve) =>
          setTimeout(resolve, LLM_RETRY_DELAY_MS * attempt),
        );
      }
    }
  }

  if (lastError) {
    throw lastError;
  }

  emitDb(progress, {
    step: "generating-description",
    status: "done",
    message: "Description generated.",
    progress: 45,
  });

  const parts = await textSplitter.splitText(description);

  emitDb(progress, {
    step: "splitting-content",
    status: "running",
    message: STEP_LABELS["splitting-content"],
    progress: 50,
  });

  logger.info(
    { dataBaseId, chunkCount: parts.length },
    "processAndStoreDatabaseDescription: description split into chunks",
  );

  emitDb(progress, {
    step: "splitting-content",
    status: "done",
    message: `${parts.length} part(s) created.`,
    progress: 55,
  });

  if (parts.length) {
    emitDb(progress, {
      step: "generating-chunks",
      status: "running",
      message: STEP_LABELS["generating-chunks"],
      progress: 60,
    });

    logger.info(
      { dataBaseId, chunkCount: parts.length },
      "processAndStoreDatabaseDescription: storing chunks with embeddings",
    );
    await DataBaseDescriptionChunkRepository.createChunks(
      parts.map((content, chunkIndex) => ({
        dataBaseId,
        chunkIndex,
        content,
      })),
    );

    emitDb(progress, {
      step: "generating-chunks",
      status: "done",
      message: `${parts.length} chunk(s) saved.`,
      progress: 70,
    });

    logger.info(
      { dataBaseId, chunkCount: parts.length },
      "processAndStoreDatabaseDescription: chunks stored with embeddings",
    );
  } else {
    logger.warn(
      { dataBaseId },
      "processAndStoreDatabaseDescription: no chunks produced from description",
    );
  }

  emitDb(progress, {
    step: "converting-embeddings",
    status: "done",
    message: "Embeddings generated.",
    progress: 80,
  });

  emitDb(progress, {
    step: "saving-database",
    status: "done",
    message: STEP_LABELS["saving-database"],
    progress: 90,
  });

  logger.info(
    { dataBaseId, chunks: parts.length },
    "processAndStoreDatabaseDescription: completed",
  );
}

/**
 * Generates a detailed description of a database structure, splits it into
 * chunks, and stores the chunks with embeddings for vector search.
 */
export async function processAndStoreDatabaseDescription({
  dataBaseId,
  schemaDescription,
  relationshipsDescription,
}: {
  dataBaseId: string;
  schemaDescription: string;
  relationshipsDescription: string;
}): Promise<void> {
  await processDatabaseDescriptionWithProgress({
    dataBaseId,
    schemaDescription,
    relationshipsDescription,
    progress: (event) => {
      logger.info(
        { step: event.step, status: event.status, message: event.message },
        "database description processing step",
      );
    },
  });
}
