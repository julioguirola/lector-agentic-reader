import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { DocumentRepository } from "@/db/documents";
import { DataBaseRepository } from "@/db/data-bases";

import DocumentUploadForm from "@/components/dashboard/document-upload-form";
import { DatabaseConnectForm } from "@/components/dashboard/database-connect-form";
import { DeleteItemButton } from "@/components/dashboard/delete-item-button";
import { Badge } from "@/components/ui/badge";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type KnowledgeItem = {
  id: string;
  nombre: string;
  type: "Document" | "Database";
};

export const instant = false;

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/auth/login");
  }

  const [documents, databases] = await Promise.all([
    DocumentRepository.listByUser(session.userId),
    DataBaseRepository.listByUser(session.userId),
  ]);

  const items: KnowledgeItem[] = [
    ...documents.map((d) => ({
      id: d.id,
      nombre: d.nombre,
      type: "Document" as const,
    })),
    ...databases.map((d) => ({
      id: d.id,
      nombre: d.name ?? "Unnamed database",
      type: "Database" as const,
    })),
  ];

  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Knowledge Base Management
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Settings
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Manage your ERP knowledge base: upload documents, connect databases,
          and remove items you no longer need.
        </p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <DocumentUploadForm />
        </div>
        <div>
          <DatabaseConnectForm />
        </div>
      </div>

      <div className="border rounded-md border-input bg-background overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-border">
              <TableHead className="text-left pb-3 px-4 font-medium text-muted-foreground">
                Name
              </TableHead>
              <TableHead className="text-left pb-3 px-4 font-medium text-muted-foreground">
                Type
              </TableHead>
              <TableHead className="text-right pb-3 px-4 font-medium text-muted-foreground w-28">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={3}
                  className="text-muted-foreground text-center py-6"
                >
                  No items yet.
                </TableCell>
              </TableRow>
            ) : (
              items.map((item) => (
                <TableRow key={item.id} className="border-b border-border">
                  <TableCell className="px-4 py-4">{item.nombre}</TableCell>
                  <TableCell className="px-4 py-4">
                    <Badge
                      variant={
                        item.type === "Document" ? "outline" : "secondary"
                      }
                    >
                      {item.type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right px-4 py-4 w-28">
                    <DeleteItemButton
                      type={
                        item.type === "Document" ? "document" : "database"
                      }
                      id={item.id}
                    />
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
