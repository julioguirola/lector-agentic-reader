import { getSession } from "@/lib/auth/session";
import { processDocumentWithProgress } from "@/lib/document-processing";
import {
  ProcessingEvent,
  processingEventToSSE,
} from "@/lib/processing-progress";
import { logger } from "@/lib/logger";

/**
 * POST /api/document-processing
 *
 * Streams document processing progress as Server-Sent Events (text/event-stream).
 *
 * Expects a multipart/form-data body with a `file` field.
 *
 * Each SSE message has `event: progress` and a JSON `data` payload shaped like
 * { step, status, message, progress? } so the client can render a step-by-step
 * progress indicator (e.g. "Splitting content...", "Generating chunks...",
 * "Converting to embeddings...").
 */
export async function POST(request: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return new Response(
      JSON.stringify({ error: "Your session has expired. Please log in again." }),
      { status: 401, headers: { "Content-Type": "application/json" } },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (error) {
    logger.error({ error }, "Failed to read multipart form data");
    return new Response(
      JSON.stringify({ error: "Could not read the uploaded file." }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const file = formData.get("file") as File | null;
  if (!file || file.size === 0) {
    return new Response(
      JSON.stringify({ error: "No file selected." }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const stream = new ReadableStream<ProcessingEvent>({
    async start(controller) {
      const emit = (event: ProcessingEvent) => {
        controller.enqueue(event);
      };

      try {
        const result = await processDocumentWithProgress(
          file,
          session.userId,
          (event) => {
            emit(event);
          },
        );

        emit({
          step: "completed",
          status: "done",
          message: "Processing completed.",
          progress: 100,
          result,
        });
        controller.close();
      } catch (error) {
        logger.error(
          { error, fileName: file.name },
          "Document processing stream failed",
        );
        emit({
          step: "error",
          status: "error",
          message:
            error instanceof Error ? error.message : "Processing failed.",
        });
        controller.error(error);
      }
    },
  });

  // Transform ProcessingEvent objects into SSE-formatted text, then encode to
  // bytes for the HTTP response body.
  const textStream = stream.pipeThrough(
    new TransformStream<ProcessingEvent, string>({
      transform(event, controller) {
        controller.enqueue(processingEventToSSE(event));
      },
    }),
  );
  const byteStream = textStream.pipeThrough(new TextEncoderStream());

  return new Response(byteStream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // disable nginx buffering
    },
  });
}
