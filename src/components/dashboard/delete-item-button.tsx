"use client";

import { startTransition, useActionState } from "react";
import { Button } from "@/components/ui/button";
import { deleteKnowledgeBaseItem } from "@/app/dashboard/settings/actions";

export function DeleteItemButton({
  type,
  id,
}: {
  type: "document" | "database";
  id: string;
}) {
  const [, formAction, isPending] = useActionState(
    deleteKnowledgeBaseItem,
    null,
  );

  async function handleDelete() {
    if (!window.confirm(`Are you sure you want to delete this ${type}?`)) {
      return;
    }
    const formData = new FormData();
    formData.append("id", id);
    formData.append("type", type);
    startTransition(() => formAction(formData));
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="destructive"
      onClick={handleDelete}
      disabled={isPending}
    >
      {isPending ? "Deleting..." : "Delete"}
    </Button>
  );
}
