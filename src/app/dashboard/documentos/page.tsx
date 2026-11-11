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

// Esta ruta lee la sesión y los documentos del usuario en cada solicitud, por
// lo que no puede prerenderizarse de forma estática. `instant = false` la
// renderiza como una ruta bloqueante (SSR por solicitud) en lugar de intentar
// prerenderizarla con datos en caché.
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
        <h1 className="text-xl font-semibold text-foreground">Documentos</h1>
        <p className="text-sm text-muted-foreground">
          Sube archivos de texto. Se extraerá su contenido y se dividirá en
          fragmentos de hasta 1000 caracteres con 200 de solapamiento. Los
          embeddings se generarán más adelante.
        </p>
      </div>

      <DocumentUploadForm />

      <div className="border rounded-md border-input bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Archivo</TableHead>
              <TableHead className="w-20">Tipo</TableHead>
              <TableHead className="w-20">Fragmentos</TableHead>
              <TableHead className="w-32 text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {documents.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={4}
                  className="text-muted-foreground text-center py-6"
                >
                  No hay documentos subidos aún.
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
