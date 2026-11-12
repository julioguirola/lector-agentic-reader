import DocumentUploadForm from "@/components/dashboard/document-upload-form";
import { DocumentRepository } from "@/db/documents";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import ProcessDocumentButton from "@/components/dashboard/process-document-button";

// This route reads the session and the user's documents on every request, so
// it cannot be statically prerendered. `instant = false` renders it as a
// blocking route (SSR per request) instead of trying to prerender it with
// cached data.
export const instant = false;

export default async function DocumentosPage() {
  const session = await getSession();
  if (!session) {
    redirect("/auth/login");
  }

  const documents = await DocumentRepository.listByUser(session.userId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Documents</h1>
        <p className="text-sm text-muted-foreground">Upload text files.</p>
      </div>

      <DocumentUploadForm />

      <div className="border rounded-md border-input bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>File</TableHead>
              <TableHead className="w-20 text-center">Chunks</TableHead>
              <TableHead className="w-32 text-right">Procesado</TableHead>
              <TableHead className="w-32 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {documents.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-muted-foreground text-center py-6"
                >
                  No documents uploaded yet.
                </TableCell>
              </TableRow>
            ) : (
              documents.map((document) => (
                <TableRow key={document.id}>
                  <TableCell>{document.nombre}</TableCell>
                  <TableCell className="text-center text-muted-foreground">
                    {document.chunks}
                  </TableCell>
                  <TableCell className="text-right">
                    <Progress value={document.processedPercentage} />
                    <span className="text-xs text-muted-foreground">
                      {document.processedPercentage}%
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <ProcessDocumentButton
                      documentId={document.id}
                      disabled={
                        document.chunks === 0 ||
                        document.processedChunks === document.chunks
                      }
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
