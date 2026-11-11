import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { parseOffice } from "officeparser";
import WordExtractor from "word-extractor";
import * as XLSX from "xlsx";

import { db } from "@/db/db";
import { documents, chunks } from "@/db/schema";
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
      throw new Error(
        "Formato de archivo no soportado para extracción de texto",
      );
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
      `Tipo de archivo no permitido. Extensiones válidas: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
    );
  }

  const mimeType = MIME_TYPES[extension as keyof typeof MIME_TYPES];
  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  logger.info(
    { fileName: file.name, extension, mimeType, size: buffer.length },
    "extrayendo texto del documento",
  );

  const text = await extractText(buffer, extension);
  if (!text || !text.trim()) {
    throw new Error("No se pudo extraer texto del archivo");
  }

  const parts = await textSplitter.splitText(text);

  const [document] = await db
    .insert(documents)
    .values({ nombre: file.name, mimeType, userId })
    .returning();

  if (parts.length) {
    await db.insert(chunks).values(
      parts.map((content, chunkIndex) => ({
        documentId: document.id,
        chunkIndex,
        content,
      })),
    );
  }

  logger.info(
    { documentId: document.id, chunks: parts.length },
    "documento y chunks guardados",
  );

  return {
    success: true,
    documentId: document.id,
    nombre: document.nombre,
    chunks: parts.length,
  };
}
