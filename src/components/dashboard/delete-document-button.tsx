"use client";

import { useTransition, useState } from "react";
import { deleteUploadedDocument } from "@/app/dashboard/documentos/actions";

export function DeleteDocumentButton({
  documentId,
}: {
  documentId: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setError(null);
    if (!window.confirm("Are you sure you want to delete this document?")) {
      return;
    }
    startTransition(async () => {
      try {
        await deleteUploadedDocument(documentId);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to delete document",
        );
      }
    });
  }

  return (
    <div className="flex w-full items-center justify-center gap-2">
      <button
        onClick={handleDelete}
        disabled={pending}
        className="text-xs text-destructive hover:underline disabled:opacity-50"
      >
        {pending ? "Deleting..." : "Delete"}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
