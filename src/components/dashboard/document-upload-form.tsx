"use client";

import { useActionState, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setClientError(null);

    const input = event.currentTarget.elements.namedItem(
      "documento",
    ) as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) {
      setClientError("Seleccione un archivo");
      return;
    }
    const extension = extensionOf(file.name);
    if (!extension || !ALLOWED_EXTENSIONS.has(extension)) {
      setClientError(
        `Tipo de archivo no permitido. Extensiones válidas: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
      );
      return;
    }

    startTransition(() => formAction(new FormData(event.currentTarget)));
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Subir documento</CardTitle>
        <CardDescription>
          Solo se aceptan: .doc, .docx, .odt, .xls, .xlsx, .ods, .pptx, .odp,
          .pdf, .txt y .md.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} onSubmit={handleSubmit} className="space-y-3">
          <input
            type="file"
            name="file"
            id="documento"
            accept={uploadAcceptAttribute()}
            className="block w-full text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/80"
          />

          {clientError && (
            <Alert variant="destructive">
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{clientError}</AlertDescription>
            </Alert>
          )}
          {state?.error && (
            <Alert variant="destructive">
              <AlertTitle>Error al procesar</AlertTitle>
              <AlertDescription>{state.error}</AlertDescription>
            </Alert>
          )}

          {state?.success && (
            <Alert>
              <AlertTitle>Documento guardado</AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          )}

          <CardFooter className="flex gap-2">
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? (
                <>
                  <Spinner className="mr-2" />
                  Procesando...
                </>
              ) : (
                "Guardar documento"
              )}
            </Button>
          </CardFooter>
        </form>
      </CardContent>
    </Card>
  );
}
