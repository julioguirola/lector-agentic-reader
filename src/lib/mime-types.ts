export const MIME_TYPES = {
  // Word
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  odt: "application/vnd.oasis.opendocument.text",

  // Excel
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ods: "application/vnd.oasis.opendocument.spreadsheet",

  // PowerPoint
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  odp: "application/vnd.oasis.opendocument.presentation",

  // Otros
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",

  // Images
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
} as const;

export type SupportedDocumentExtension = keyof typeof MIME_TYPES;

export const ALLOWED_EXTENSIONS = new Set(Object.keys(MIME_TYPES));

export function extensionOf(fileName: string): string | undefined {
  const parts = fileName.trim().split(".");
  if (parts.length < 2) {
    return undefined;
  }
  return parts[parts.length - 1].toLowerCase();
}

export function uploadAcceptAttribute(): string {
  return Object.entries(MIME_TYPES)
    .map(([ext, mime]) => `.${ext},${mime}`)
    .join(",");
}
