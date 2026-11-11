import DocumentUploadForm from "@/components/dashboard/document-upload-form";
import { listUploadedDocuments } from "@/app/dashboard/documentos/actions";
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
import { Badge } from "@/components/ui/badge";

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

  const documents = await listUploadedDocuments(session.userId);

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
              <TableHead className="w-20">Type</TableHead>
              <TableHead className="w-20">Fragments</TableHead>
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
                  <TableCell>
                    <Badge variant="outline">{document.mimeType}</Badge>
                  </TableCell>
                  <TableCell>
                    <span className="text-muted-foreground">—</span>
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">
                    <span className="text-muted-foreground">—</span>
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
