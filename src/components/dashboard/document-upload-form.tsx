"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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
import { ProcessingStream } from "@/components/dashboard/processing-stream";
import {
  ALLOWED_EXTENSIONS,
  extensionOf,
  uploadAcceptAttribute,
} from "@/lib/mime-types";

export default function DocumentUploadForm() {
  const router = useRouter();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingKey, setProcessingKey] = useState(0);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
    setClientError(null);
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
    setError(null);
    setSuccess(null);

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

    setIsProcessing(true);
    setProcessingKey((key) => key + 1);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload document</CardTitle>
        <CardDescription>
          Only accepted: .doc, .docx, .odt, .xls, .xlsx, .ods, .pptx, .odp,
          .pdf, .txt, .md and images (.jpg, .jpeg, .png, .webp, .gif, .bmp).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-center gap-3 w-full">
            <input
              type="file"
              name="file"
              id="documento"
              accept={uploadAcceptAttribute()}
              onChange={handleFileChange}
              disabled={isProcessing}
              className="flex-1 min-w-0 text-sm text-muted-foreground file:py-2 file:px-4 file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/80 disabled:file:bg-muted disabled:file:text-muted-foreground"
            />
            {selectedFile && (
              <Button
                type="submit"
                disabled={isProcessing || !selectedFile}
              >
                {isProcessing ? (
                  <>
                    <Spinner className="mr-2" />
                    Uploading...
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
        </form>

        {isProcessing && (
          <ProcessingStream
            key={processingKey}
            actionUrl="/api/document-processing"
            buildFormData={() => {
              const formData = new FormData();
              if (selectedFile) {
                formData.append("file", selectedFile);
              }
              return formData;
            }}
            title="Processing document"
            onComplete={() => {
              setIsProcessing(false);
              setSuccess("Document processed successfully.");
              setSelectedFile(null);
              router.refresh();
            }}
            onError={(message) => {
              setIsProcessing(false);
              setError(message);
              setProcessingKey((key) => key + 1);
            }}
          />
        )}

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Error processing</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {success && (
          <Alert>
            <AlertTitle>File processed</AlertTitle>
            <AlertDescription>{success}</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
