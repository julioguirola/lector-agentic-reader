import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import OpenAI from "openai";

import { DataBaseDescriptionChunkRepository } from "@/db/database-description-chunks";
import { logger } from "@/lib/logger";

const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 200,
});

// Prompt to generate a description of a database structure from table names.
const DATABASE_DESCRIPTION_PROMPT = `You are an expert database architect and data analyst. You are given a list of table names from a PostgreSQL database.

Based only on these table names, produce a detailed description of the likely database structure and domain. Your description must:

- Explain the overall purpose and domain of the database based on the table names.
- CRITICAL: Do NOT generate any content that could be rejected by content safety screening. This includes, but is not limited to: sexually explicit content, violence, hate speech, harassment, dangerous activities, illegal acts, or personal sensitive data. Keep all descriptions strictly technical, neutral, and focused on database structure only.
- If a table name could be interpreted as sensitive, describe it generically as a business record table without speculating on specific content.
- Do not infer or mention personal data, financial secrets, credentials, or any PII (personally identifiable information).
- Use only professional, business-appropriate terminology.

Write in English. Be thorough but acknowledge that this is an inference from table names only.

Here are the table names:

{DATABASE_SCHEMA}`;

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
  logger.info({ dataBaseId }, "processAndStoreDatabaseDescription: starting");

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

  logger.info(
    { dataBaseId, promptLength: prompt.length },
    "processAndStoreDatabaseDescription: calling LLM to generate description",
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

  const parts = await textSplitter.splitText(description);

  logger.info(
    { dataBaseId, chunkCount: parts.length },
    "processAndStoreDatabaseDescription: description split into chunks",
  );

  if (parts.length) {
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

  logger.info(
    { dataBaseId, chunks: parts.length },
    "processAndStoreDatabaseDescription: completed",
  );
}
