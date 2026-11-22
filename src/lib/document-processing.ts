import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { parseOffice } from "officeparser";
import WordExtractor from "word-extractor";
import * as XLSX from "xlsx";
import OpenAI from "openai";

import { DocumentRepository } from "@/db/documents";
import { ALLOWED_EXTENSIONS, MIME_TYPES, extensionOf } from "@/lib/mime-types";
import { logger } from "@/lib/logger";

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

Write in English. Be exhaustive and detailed. The description will be used to index this image in a knowledge base, so it must be self-contained and information-dense.`;

/**
 * Sends the image to a vision model and returns an extremely detailed text
 * description of its contents.
 */
async function describeImage(buffer: Buffer, mimeType: string): Promise<string> {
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

export interface ProcessDocumentResult {
  success: boolean;
  documentId: string;
  nombre: string;
  chunks: number;
}

export async function processAndStoreDocument(
  file: File,
  userId: string,
): Promise<ProcessDocumentResult> {
  const extension = extensionOf(file.name);
  if (!extension || !ALLOWED_EXTENSIONS.has(extension)) {
    throw new Error(
      `File type not allowed. Valid extensions: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
    );
  }

  const mimeType = MIME_TYPES[extension as keyof typeof MIME_TYPES];
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  let text: string;

  if (IMAGE_EXTENSIONS.has(extension)) {
    logger.info(
      { fileName: file.name, extension, mimeType, size: buffer.length },
      "generating detailed description from image",
    );
    // If the description cannot be generated, no document row is created so
    // nothing is left in the database. The user can re-upload the image to
    // retry.
    text = await describeImage(buffer, mimeType);
  } else {
    logger.info(
      { fileName: file.name, extension, mimeType, size: buffer.length },
      "extracting text from document",
    );
    text = await extractText(buffer, extension);
    if (!text || !text.trim()) {
      throw new Error("No se pudo extraer texto del archivo");
    }
  }

  if (!text || !text.trim()) {
    throw new Error("No se pudo obtener texto del archivo");
  }

  const parts = await textSplitter.splitText(text);

  const document = await DocumentRepository.createDocument({
    nombre: file.name,
    mimeType,
    userId,
  });

  if (parts.length) {
    await DocumentRepository.createChunks(
      parts.map((content, chunkIndex) => ({
        documentId: document.id,
        chunkIndex,
        content,
      })),
    );
  }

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
