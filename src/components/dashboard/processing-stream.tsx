"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RiCheckLine, RiErrorWarningLine, RiLoader4Line } from "@remixicon/react";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ProcessingEvent,
  computeOverallProgress,
  STEP_LABELS,
} from "@/lib/processing-progress";

export interface ProcessingStreamProps {
  actionUrl: string;
  buildFormData: () => FormData;
  title?: string;
  onComplete?: (result: unknown) => void;
  onError?: (message: string) => void;
}

const STEP_KEYS: (keyof typeof STEP_LABELS)[] = [
  "validating",
  "reading",
  "extracting-text",
  "describing-image",
  "generating-description",
  "splitting-content",
  "generating-chunks",
  "converting-embeddings",
  "saving-database",
  "connecting",
  "fetching-schema",
];

function stepIcon(status: ProcessingEvent["status"]) {
  if (status === "done") return <RiCheckLine size={14} />;
  if (status === "error") return <RiErrorWarningLine size={14} />;
  return <RiLoader4Line size={14} className="animate-spin" />;
}

function stepStatusClass(status: ProcessingEvent["status"]) {
  switch (status) {
    case "done":
      return "text-green-foreground";
    case "error":
      return "text-destructive";
    default:
      return "text-muted-foreground";
  }
}

/**
 * Consumes a Server-Sent Events stream from `actionUrl` and renders a
 * step-by-step processing indicator with verbs (e.g. "Splitting content...",
 * "Generating chunks...", "Converting to embeddings...") plus an overall
 * progress bar.
 *
 * The component auto-starts when mounted. The parent should mount/unmount it
 * (e.g. keyed on a counter) to (re)start a processing run and handle
 * `onComplete`/`onError` to hide it and persist the result.
 *
 * Only the latest event per step is kept, so a step that already finished
 * renders as done (check icon) instead of re-showing an older running spinner.
 */
export function ProcessingStream({
  actionUrl,
  buildFormData,
  title = "Processing...",
  onComplete,
  onError,
}: ProcessingStreamProps) {
  const [stepEvents, setStepEvents] = useState<
    Record<string, ProcessingEvent>
  >({});
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setResult] = useState<unknown>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const events = useMemo(() => Object.values(stepEvents), [stepEvents]);

  const start = useCallback(async (signal: AbortSignal) => {
    setStepEvents({});
    setError(null);
    setResult(null);
    setStreaming(true);

    try {
      const formData = buildFormData();
      const response = await fetch(actionUrl, {
        method: "POST",
        body: formData,
        signal,
      });

      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => "");
        throw new Error(text || `Request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Split on SSE message boundary (blank line).
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const part of parts) {
          if (!part.trim()) continue;
          const dataLine = part
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!dataLine) continue;
          let event: ProcessingEvent;
          try {
            event = JSON.parse(dataLine.slice("data: ".length));
          } catch {
            continue;
          }
          // Keep only the latest event per step so finished steps are not
          // shadowed by an older running event of the same step.
          setStepEvents((prev) => ({ ...prev, [event.step]: event }));

          if (event.status === "error") {
            setError(event.message);
            setStreaming(false);
            reader.releaseLock();
            onError?.(event.message);
            return;
          }
          if (event.step === "completed") {
            setResult(event.result);
            setStreaming(false);
            reader.releaseLock();
            onComplete?.(event.result);
            return;
          }
        }
      }

      if (!signal.aborted) {
        setStreaming(false);
        // Si el stream de SSE terminó sin un evento explícito de "completed"
        // o "error" (por ejemplo, el servidor cerró la conexión sin notificar),
        // notificamos al padre con onComplete para que pueda resetear su estado
        // de procesamiento y habilitar el botón de nuevo.
        onComplete?.(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      const message =
        err instanceof Error && err.message !== "NetworkError when attempting to fetch resource."
          ? err.message
          : "The processing stream was interrupted. Check your connection and try again.";
      setError(message);
      setStreaming(false);
      onError?.(message);
    } finally {
      controllerRef.current = null;
    }
  }, [actionUrl, buildFormData, onComplete, onError]);

  useEffect(() => {
    const ctrl = new AbortController();
    controllerRef.current = ctrl;
    let active = true;

    // Yield to the microtask queue before touching state so that state updates
    // do not run synchronously during the effect's execution (avoids cascading
    // renders and satisfies the react-hooks set-state-in-effect rule).
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      await start(ctrl.signal);
    })();

    return () => {
      active = false;
      ctrl.abort();
    };
  }, [start]);

  const progress = computeOverallProgress(events);
  const isError = events.some((e) => e.status === "error");
  const hasRunning = events.some((e) => e.status === "running");

  return (
    <Card className="border border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          {hasRunning && <RiLoader4Line size={14} className="animate-spin mr-1" />}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 pt-4">
        {error && (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          {STEP_KEYS.map((step) => {
            const event = stepEvents[step];
            if (!event) return null;
            const label =
              event.message || STEP_LABELS[step];
            return (
              <div
                key={step}
                className={`flex items-center gap-3 ${
                  event.status === "done"
                    ? "text-green-foreground/90"
                    : event.status === "error"
                      ? "text-destructive/90"
                      : "text-foreground"
                }`}
              >
                <span className={`shrink-0 ${stepStatusClass(event.status)}`}>
                  {stepIcon(event.status)}
                </span>
                <span className="text-sm">{label}</span>
              </div>
            );
          })}
        </div>

        <Progress value={progress} />
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{Math.round(progress)}%</span>
          {isError ? (
            <span className="text-destructive">Failed</span>
          ) : streaming ? (
            <span>In progress</span>
          ) : (
            <span>Completed</span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
