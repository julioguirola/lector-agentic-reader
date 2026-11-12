"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { processDocumentEmbeddings } from "@/app/dashboard/documentos/actions";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export default function ProcessDocumentButton({
  documentId,
  disabled = false,
}: {
  documentId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleProcess() {
    setError(null);
    startTransition(async () => {
      const result = await processDocumentEmbeddings(documentId);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={disabled || pending}
        onClick={handleProcess}
      >
        {pending ? (
          <>
            <Spinner />
            Processing...
          </>
        ) : (
          "Process"
        )}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
