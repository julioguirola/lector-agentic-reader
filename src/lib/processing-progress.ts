export type ProcessingStep =
  | "validating"
  | "reading"
  | "extracting-text"
  | "describing-image"
  | "generating-description"
  | "splitting-content"
  | "generating-chunks"
  | "converting-embeddings"
  | "saving-database"
  | "connecting"
  | "fetching-schema"
  | "completed"
  | "error";

export type ProcessingStatus = "running" | "done" | "error";

export interface ProcessingEvent {
  step: ProcessingStep;
  status: ProcessingStatus;
  message: string;
  progress?: number;
  result?: unknown;
}

/**
 * User-facing label for each processing step. All texts are in English as per
 * project conventions.
 */
export const STEP_LABELS: Record<ProcessingStep, string> = {
  validating: "Validating...",
  reading: "Reading file...",
  "extracting-text": "Extracting text...",
  "describing-image": "Describing image...",
  "generating-description": "Generating detailed description...",
  "splitting-content": "Splitting content...",
  "generating-chunks": "Generating chunks...",
  "converting-embeddings": "Converting to embeddings...",
  "saving-database": "Saving to database...",
  connecting: "Connecting to database...",
  "fetching-schema": "Fetching database schema...",
  completed: "Completed",
  error: "Error",
};

/**
 * Ordered step sequence used to compute an overall progress percentage when the
 * server does not provide an explicit `progress` value.
 */
export const STEP_ORDER: ProcessingStep[] = [
  "validating",
  "reading",
  "extracting-text",
  "describing-image",
  "generating-description",
  "splitting-content",
  "generating-chunks",
  "converting-embeddings",
  "saving-database",
];

/**
 * Serializes a processing event as a Server-Sent Event (SSE) message.
 */
export function processingEventToSSE(event: ProcessingEvent): string {
  return `event: progress\ndata: ${JSON.stringify(event)}\n\n`;
}

/**
 * Computes an overall progress percentage (0-100) from a list of events.
 * Uses the explicit `progress` field when available, otherwise falls back to
 * the ratio of completed steps.
 */
export function computeOverallProgress(events: ProcessingEvent[]): number {
  const explicit = events
    .slice()
    .reverse()
    .find((e) => e.progress != null)?.progress;
  if (explicit != null) {
    return Math.min(100, Math.max(0, explicit));
  }

  const doneCount = events.filter((e) => e.status === "done").length;
  const running = events.findLast((e) => e.status === "running");

  if (doneCount === 0 && !running) return 0;
  if (running && doneCount === STEP_ORDER.length) return 100;

  const base = (doneCount / STEP_ORDER.length) * 100;
  return running ? Math.min(base + 10, 95) : Math.min(base, 100);
}
