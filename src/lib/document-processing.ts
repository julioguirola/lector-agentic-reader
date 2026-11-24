import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { parseOffice } from "officeparser";
import WordExtractor from "word-extractor";
import * as XLSX from "xlsx";
import OpenAI from "openai";

import { DocumentRepository } from "@/db/documents";
import { ALLOWED_EXTENSIONS, MIME_TYPES, extensionOf } from "@/lib/mime-types";
import { logger } from "@/lib/logger";
import { embed } from "@/lib/embedder";
import { ProcessingEvent, STEP_LABELS } from "@/lib/processing-progress";

const textSplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 1000,
  chunkOverlap: 200,
});

type OfficeFileType =
  | "docx"
  | "pptx"
  | "xlsx"
  | "odt"
  | "odp"
  | "ods"
  | "pdf"
  | "md";

// File extensions that are images and must be described by a vision model
// before being chunked and embedded like any other document.
export const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "bmp",
]);

// Prompt designed to obtain an exhaustive, meticulous description of everything
// visible in the image, so the resulting text can be indexed and retrieved.
const IMAGE_DESCRIPTION_PROMPT = `You are an expert visual analyst. Analyze the provided image and produce a comprehensive, exhaustive, meticulous text description of everything visible in it. Do not omit anything.

Cover, at a minimum:
- The overall scene, subject, and purpose of the image.
- Every object, person, animal, and element present, including their colors, shapes, sizes, positions, textures, materials, and condition.
- All text, writing, signs, labels, captions, numbers, and logos visible in the image; transcribe them exactly as they appear.
- The layout, composition, background, foreground, and spatial relationships between elements.
- Lighting, colors, atmosphere, style, and perspective.
- Any charts, diagrams, tables, maps, forms, schematics, or technical drawings: describe their content, structure, and any data or text they contain in full detail.
- Fine details, small elements, patterns, and anything else visible, however minor.
- CRITICAL: Do NOT generate any content that could be rejected by content safety screening. This includes, but is not limited to: sexually explicit content, violence, hate speech, harassment, dangerous activities, illegal acts, or personal sensitive data. Keep all descriptions strictly technical, neutral, and focused on database structure only.
- If a table name could be interpreted as sensitive, describe it generically as a business record table without speculating on specific content.
- Do not infer or mention personal data, financial secrets, credentials, or any PII (personally identifiable information).
- Be self-contained and information-dense, so it can be used for semantic search and retrieval.

Write in English. Be exhaustive and detailed. The description will be used to index this image in a knowledge base, so it must be self-contained and information-dense.`;

// Prompt to generate a super detailed description of an entire document's content.
const DOCUMENT_DESCRIPTION_PROMPT = `You are an expert document analyst. You are given the full extracted text of a document. Produce a super detailed, exhaustive description of the entire document content. 

Your description must:
- Summarize the document's purpose, topic, and main themes.
- Be self-contained and information-dense, so it can be used for semantic search and retrieval.
- CRITICAL: Do NOT generate any content that could be rejected by content safety screening. This includes, but is not limited to: sexually explicit content, violence, hate speech, harassment, dangerous activities, illegal acts, or personal sensitive data. Keep all descriptions strictly technical, neutral, and focused on database structure only.
- If a table name could be interpreted as sensitive, describe it generically as a business record table without speculating on specific content.
- Do not infer or mention personal data, financial secrets, credentials, or any PII (personally identifiable information).

Write in English. Be exhaustive and meticulous. Do not omit any important information from the source text.

Here is the document content:

{DOCUMENT_CONTENT}`;

/**
 * Sends the image to a vision model and returns an extremely detailed text
 * description of its contents.
 */
async function describeImage(
  buffer: Buffer,
  mimeType: string,
): Promise<string> {
  const base64 = buffer.toString("base64");
  const openai = new OpenAI({
    baseURL: process.env.NVIDIA_BASE_URL,
    apiKey: process.env.NVIDIA_API_KEY,
  });

  const completion = await openai.chat.completions.create({
    model: process.env.VISION_MODEL ?? process.env.PRIMARY_MODEL!,
    temperature: 0.2,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: IMAGE_DESCRIPTION_PROMPT },
          {
            type: "image_url",
            image_url: { url: `data:${mimeType};base64,${base64}` },
          },
        ],
      },
    ],
  });

  if (!("choices" in completion)) {
    throw new Error("Unexpected response from vision model");
  }
  const text = completion.choices[0]?.message?.content?.trim();
  if (!text) {
    throw new Error("No se pudo generar una descripción de la imagen");
  }
  return text;
}

async function extractText(buffer: Buffer, extension: string): Promise<string> {
  switch (extension) {
    case "doc": {
      const word = await new WordExtractor().extract(buffer);
      return word.getBody() ?? "";
    }
    case "docx":
    case "pptx":
    case "xlsx":
    case "odt":
    case "odp":
    case "ods":
    case "pdf":
    case "md": {
      const ast = await parseOffice(buffer, {
        fileType: extension as OfficeFileType,
      });
      return (await ast.to("text")).value ?? "";
    }

    case "xls": {
      const workbook = XLSX.read(buffer, { type: "buffer" });
      return workbook.SheetNames.map((sheet) =>
        XLSX.utils.sheet_to_csv(workbook.Sheets[sheet]),
      ).join("\n");
    }
    case "txt":
      return buffer.toString("utf-8");
    default:
      throw new Error("File format not supported for text extraction");
  }
}

/**
 * Generates a super detailed description of the full document text using an AI
 * model. The description is then split into chunks for embedding.
 */
async function generateDetailedDescription(fullText: string): Promise<string> {
  const openai = new OpenAI({
    baseURL: process.env.NVIDIA_BASE_URL,
    apiKey: process.env.NVIDIA_API_KEY,
  });

  const prompt = DOCUMENT_DESCRIPTION_PROMPT.replace(
    "{DOCUMENT_CONTENT}",
    fullText,
  );

  const completion = await openai.chat.completions.create({
    model: process.env.PRIMARY_MODEL!,
    temperature: 0.2,
    messages: [{ role: "user", content: prompt }],
  });

  const description = completion.choices[0]?.message?.content?.trim() || "";
  if (!description) {
    throw new Error("Could not generate document description");
  }
  return description;
}

export interface ProcessDocumentResult {
  success: boolean;
  documentId: string;
  nombre: string;
  chunks: number;
}

type ProgressCallback = (event: ProcessingEvent) => void;

function emit(progress: ProgressCallback | undefined, event: ProcessingEvent) {
  progress?.(event);
  logger.debug(
    { step: event.step, status: event.status, message: event.message },
    "document processing progress",
  );
}

export async function processDocumentWithProgress(
  file: File,
  userId: string,
  progress?: ProgressCallback,
): Promise<ProcessDocumentResult> {
  const extension = extensionOf(file.name);
  if (!extension || !ALLOWED_EXTENSIONS.has(extension)) {
    throw new Error(
      `File type not allowed. Valid extensions: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
    );
  }

  const mimeType = MIME_TYPES[extension as keyof typeof MIME_TYPES];

  if (await DocumentRepository.existsByNameAndUser(file.name, userId)) {
    throw new Error(`A document named "${file.name}" has already been uploaded.`);
  }

  emit(progress, {
    step: "validating",
    status: "running",
    message: STEP_LABELS.validating,
    progress: 5,
  });

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  emit(progress, {
    step: "validating",
    status: "done",
    message: "File validated.",
    progress: 8,
  });

  emit(progress, {
    step: "reading",
    status: "running",
    message: STEP_LABELS.reading,
    progress: 10,
  });

  emit(progress, {
    step: "reading",
    status: "done",
    message: "File read.",
    progress: 15,
  });

  let fullText: string;

  if (IMAGE_EXTENSIONS.has(extension)) {
    emit(progress, {
      step: "describing-image",
      status: "running",
      message: STEP_LABELS["describing-image"],
      progress: 20,
    });
    fullText = await describeImage(buffer, mimeType);
  } else {
    emit(progress, {
      step: "extracting-text",
      status: "running",
      message: STEP_LABELS["extracting-text"],
      progress: 20,
    });
    fullText = await extractText(buffer, extension);
    if (!fullText || !fullText.trim()) {
      throw new Error("Could not extract text from file");
    }
  }

  if (!fullText || !fullText.trim()) {
    throw new Error("Could not obtain text from file");
  }

  emit(progress, {
    step: IMAGE_EXTENSIONS.has(extension)
      ? "describing-image"
      : "extracting-text",
    status: "done",
    message: "Text obtained.",
    progress: 30,
  });

  // Generate a super detailed description of the full document content.
  emit(progress, {
    step: "generating-description",
    status: "running",
    message: STEP_LABELS["generating-description"],
    progress: 40,
  });
  const description = await generateDetailedDescription(fullText);
  emit(progress, {
    step: "generating-description",
    status: "done",
    message: "Description generated.",
    progress: 45,
  });

  // Split the description into chunks for embedding.
  emit(progress, {
    step: "splitting-content",
    status: "running",
    message: STEP_LABELS["splitting-content"],
    progress: 50,
  });
  const parts = await textSplitter.splitText(description);
  emit(progress, {
    step: "splitting-content",
    status: "done",
    message: `${parts.length} part(s) created.`,
    progress: 55,
  });

  const document = await DocumentRepository.createDocument({
    nombre: file.name,
    mimeType,
    content: fullText,
    userId,
  });

  emit(progress, {
    step: "generating-chunks",
    status: "running",
    message: STEP_LABELS["generating-chunks"],
    progress: 60,
  });

  let insertedChunks: Awaited<
    ReturnType<typeof DocumentRepository.createChunks>
  > = [];
  if (parts.length) {
    insertedChunks = await DocumentRepository.createChunks(
      parts.map((content, chunkIndex) => ({
        documentId: document.id,
        chunkIndex,
        content,
      })),
    );
  }
  emit(progress, {
    step: "generating-chunks",
    status: "done",
    message: `${insertedChunks.length} chunk(s) saved.`,
    progress: 70,
  });

  if (insertedChunks.length) {
    // Generate embeddings for the new chunks immediately during upload
    emit(progress, {
      step: "converting-embeddings",
      status: "running",
      message: STEP_LABELS["converting-embeddings"],
      progress: 80,
    });
    const chunkEmbeddings = await embed(
      insertedChunks.map((chunk) => chunk.content),
      "passage",
    );

    for (const [index, chunk] of insertedChunks.entries()) {
      await DocumentRepository.updateChunkEmbedding(
        chunk.id,
        chunkEmbeddings[index],
      );
    }

    emit(progress, {
      step: "converting-embeddings",
      status: "done",
      message: "Embeddings generated.",
      progress: 90,
    });

    logger.info(
      { documentId: document.id, chunks: insertedChunks.length },
      "document chunks embedded during upload",
    );
  }

  emit(progress, {
    step: "saving-database",
    status: "done",
    message: STEP_LABELS["saving-database"],
    progress: 95,
  });

  logger.info(
    { documentId: document.id, chunks: parts.length },
    "document and chunks saved",
  );

  return {
    success: true,
    documentId: document.id,
    nombre: document.nombre,
    chunks: parts.length,
  };
}

export async function processAndStoreDocument(
  file: File,
  userId: string,
): Promise<ProcessDocumentResult> {
  return processDocumentWithProgress(file, userId, (event) => {
    logger.info(
      { step: event.step, status: event.status, message: event.message },
      "document processing step",
    );
  });
}
