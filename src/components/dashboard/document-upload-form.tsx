"use client";

import { useActionState, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { uploadDocument } from "@/app/dashboard/documentos/actions";
import {
  ALLOWED_EXTENSIONS,
  extensionOf,
  uploadAcceptAttribute,
} from "@/lib/mime-types";

export default function DocumentUploadForm() {
  const [pending, startTransition] = useTransition();
  const [state, formAction] = useActionState(uploadDocument, null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (!file) {
      return;
    }
    const extension = extensionOf(file.name);
    if (!extension || !ALLOWED_EXTENSIONS.has(extension)) {
      setClientError(
        `File type not allowed. Valid extensions: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
      );
    } else {
      setClientError(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setClientError(null);

    const file = selectedFile;
    if (!file) {
      setClientError("Select a file");
      return;
    }
    const extension = extensionOf(file.name);
    if (!extension || !ALLOWED_EXTENSIONS.has(extension)) {
      setClientError(
        `File type not allowed. Valid extensions: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
      );
      return;
    }

    startTransition(() => formAction(new FormData(event.currentTarget)));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload document</CardTitle>
        <CardDescription>
          Only accepted: .doc, .docx, .odt, .xls, .xlsx, .ods, .pptx, .odp,
          .pdf, .txt, .md and images (.jpg, .jpeg, .png, .webp, .gif, .bmp).
Images are described in detail by an AI model before being indexed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center gap-3 w-full">
            <input
              type="file"
              name="file"
              id="documento"
              accept={uploadAcceptAttribute()}
              onChange={handleFileChange}
              className="flex-1 min-w-0 text-sm text-muted-foreground file:py-2 file:px-4 file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/80"
            />
            {selectedFile && (
              <Button type="submit" disabled={pending}>
                {pending ? (
                  <>
                    <Spinner className="mr-2" />
                    Processing...
                  </>
                ) : (
                  "Upload"
                )}
              </Button>
            )}
          </div>

          {clientError && (
            <Alert variant="destructive">
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{clientError}</AlertDescription>
            </Alert>
          )}
          {state?.error && (
            <Alert variant="destructive">
              <AlertTitle>Error processing</AlertTitle>
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}

          {state?.success && (
            <Alert>
              <AlertTitle>File Saved</AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
