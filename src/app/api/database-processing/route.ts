import { getSession } from "@/lib/auth/session";
import { connectDatabaseWithProgress } from "@/lib/database-connection";
import {
  ProcessingEvent,
  processingEventToSSE,
} from "@/lib/processing-progress";
import { logger } from "@/lib/logger";

/**
 * POST /api/database-processing
 *
 * Streams database connection + description processing progress as
 * Server-Sent Events (text/event-stream).
 *
 * Expects a multipart/form-data body with `url` and optional `name` fields.
 *
 * Each SSE message has `event: progress` and a JSON `data` payload shaped like
 * { step, status, message, progress? } so the client can render a step-by-step
 * progress indicator.
 */
export async function POST(request: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return new Response(
      JSON.stringify({
        error: "Your session has expired. Please log in again.",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (error) {
    logger.error({ error }, "Failed to read multipart form data");
    return new Response(
      JSON.stringify({ error: "Could not read the connection data." }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const url = formData.get("url") as string | null;
  const name = formData.get("name") as string | null;

  const stream = new ReadableStream<ProcessingEvent>({
    async start(controller) {
      const emit = (event: ProcessingEvent) => {
        controller.enqueue(event);
      };

      try {
        const result = await connectDatabaseWithProgress(url ?? "", name, (event) => {
          emit(event);
        });

        try {
          emit({
            step: "completed",
            status: "done",
            message: "Database connected and processed.",
            progress: 100,
            result,
          });
          controller.close();
        } catch {
          // El stream ya fue cerrado por el cliente; no hay nada más que enviar.
        }
      } catch (error) {
        logger.error({ error }, "Database processing stream failed");
        try {
          emit({
            step: "error",
            status: "error",
            message:
              error instanceof Error ? error.message : "Processing failed.",
          });
          controller.error(error);
        } catch {
          // El stream ya fue cerrado por el cliente; no hay nada más que enviar.
        }
      }
    },
  });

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
      "X-Accel-Buffering": "no",
    },
  });
}
