import { sendChatMessage, type ChatStepEvent } from "@/app/dashboard/chat/actions";

export const maxDuration = 300;

export async function POST(req: Request): Promise<Response> {
  try {
    const body = (await req.json()) as {
      chatId?: string | null;
      question: string;
    };

    if (!body.question || typeof body.question !== "string") {
      return new Response(
        JSON.stringify({ error: "Question is required." }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const write = (event: ChatStepEvent) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        };

        try {
          const result = await sendChatMessage(
            body.chatId ?? null,
            body.question,
            (step) => write(step),
          );

          if (result.error) {
            write({ step: "error", status: "error", message: result.error });
            controller.close();
            return;
          }

          // El evento completed ya lo emite sendChatMessage con el resultado.
          controller.close();
        } catch (error) {
          write({
            step: "error",
            status: "error",
            message:
              error instanceof Error ? error.message : "Unknown error",
          });
          controller.error(error);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  } catch {
    return new Response(
      JSON.stringify({ error: "Failed to start stream" }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
}
