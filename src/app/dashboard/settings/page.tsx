import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { DocumentRepository } from "@/db/documents";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  RiFileTextLine,
} from "@remixicon/react";
import DocumentUploadForm from "@/components/dashboard/document-upload-form";
import { DatabaseManager } from "@/components/dashboard/estadisticas/database-manager";
import { DeleteDocumentButton } from "@/components/dashboard/delete-document-button";

export const instant = false;

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) {
    redirect("/auth/login");
  }

  const documents = await DocumentRepository.listByUser(session.userId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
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

      <div className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-9 lg:col-span-8">
          <DocumentManager documents={documents} />
        </div>
        <div className="md:col-span-4 lg:col-span-5">
          <DatabaseManager />
        </div>
      </div>
    </div>
  );
}

function DocumentManager({
  documents,
}: {
  documents: Array<{
    id: string;
    nombre: string;
    mimeType: string;
    content: string | null;
    chunks: number;
    processedChunks: number;
    processedPercentage: number;
  }>;
}) {
  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>
          <RiFileTextLine className="mr-2 size-4 text-muted-foreground" />
          Documents
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <DocumentUploadForm />

        <div className="border rounded-md border-input bg-background overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left pb-3 px-4 font-medium text-muted-foreground">
                    File
                  </th>
                  <th className="text-center pb-3 px-4 font-medium text-muted-foreground w-16">
                    Chunks
                  </th>
                  <th className="text-center pb-3 px-4 font-medium text-muted-foreground w-24">
                    Processed
                  </th>
                  <th className="text-center pb-3 px-4 font-medium text-muted-foreground w-28">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {documents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="text-muted-foreground text-center py-6"
                    >
                      No documents uploaded yet.
                    </td>
                  </tr>
                ) : (
                  documents.map((document) => (
                    <tr key={document.id} className="border-b border-border">
                      <td className="px-4 py-4">{document.nombre}</td>
                      <td className="text-center text-muted-foreground px-4 py-4 w-16">
                        {document.chunks}
                      </td>
                      <td className="text-center text-muted-foreground px-4 py-4 w-24">
                        <span className="text-xs">
                          {document.processedPercentage}%
                        </span>
                      </td>
                      <td className="text-center px-4 py-4 w-28">
                        <DeleteDocumentButton documentId={document.id} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
