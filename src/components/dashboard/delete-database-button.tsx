"use client";

import { useTransition, useState } from "react";
import { deleteDatabase } from "@/app/dashboard/estadisticas/actions";

export function DeleteDatabaseButton({
  databaseId,
}: {
  databaseId: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setError(null);
    if (!window.confirm("Are you sure you want to remove this database?")) {
      return;
    }
    startTransition(async () => {
      try {
        await deleteDatabase(databaseId);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to delete database",
        );
      }
    });
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleDelete}
        disabled={pending}
        className="text-xs text-destructive hover:underline disabled:opacity-50"
      >
        {pending ? "Removing..." : "Delete"}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
