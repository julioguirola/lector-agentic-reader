import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import OpenAI from "openai";

import {
  DataBaseDescriptionChunkRepository,
} from "@/db/database-description-chunks";
import { logger } from "@/lib/logger";

const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 200,
});

// Prompt to generate a detailed description of a database structure.
const DATABASE_DESCRIPTION_PROMPT = `You are an expert database architect and data analyst. You are given the full schema of a PostgreSQL database, including tables, columns, data types, constraints, and foreign key relationships.

Produce a super detailed, exhaustive description of this database structure. Your description must:

- Explain the overall purpose and domain of the database (e.g., ERP, sales, inventory, HR, etc.) based on table and column names.
- Describe every table: its purpose, what kind of records it stores, and its key columns.
- Describe every column: name, data type, whether it is nullable, primary key, foreign key, and any constraints.
- Describe all foreign key relationships and how tables connect (which joins are possible).
- Mention any obvious measures, metrics, dimensions, dates, and categorical fields that could be used for analytics and reporting.
- Be self-contained and information-dense, so it can be used for semantic search to find which database matches a user's question.

Write in English. Be exhaustive and meticulous.

Here is the database schema:

{DATABASE_SCHEMA}

Foreign key relationships:

{RELATIONSHIPS}`;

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
  const openai = new OpenAI({
    baseURL: process.env.NVIDIA_BASE_URL,
    apiKey: process.env.NVIDIA_API_KEY,
  });

  const prompt = DATABASE_DESCRIPTION_PROMPT
    .replace("{DATABASE_SCHEMA}", schemaDescription)
    .replace("{RELATIONSHIPS}", relationshipsDescription || "No foreign key relationships found.");

  const completion = await openai.chat.completions.create({
    model: process.env.PRIMARY_MODEL!,
    temperature: 0.2,
    messages: [
      { role: "user", content: prompt },
    ],
  });

  const description =
    completion.choices[0]?.message?.content?.trim() || "";
  if (!description) {
    throw new Error("Could not generate database description");
  }

  const parts = await textSplitter.splitText(description);

  if (parts.length) {
    await DataBaseDescriptionChunkRepository.createChunks(
      parts.map((content, chunkIndex) => ({
        dataBaseId,
        chunkIndex,
        content,
      })),
    );
  }

  logger.info(
    { dataBaseId, chunks: parts.length },
    "database description chunks saved",
  );
}
