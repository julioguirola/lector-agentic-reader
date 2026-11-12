import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DocumentRepository } from "@/db/documents";
import { ChatRepository } from "@/db/chats";
import { UserRepository } from "@/db/users";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import {
  RiArrowRightLine,
  RiChat3Line,
  RiFileTextLine,
} from "@remixicon/react";

export const instant = false;

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) {
    redirect("/auth/login");
  }

  const [documents, user, chats] = await Promise.all([
    DocumentRepository.listByUser(session.userId),
    UserRepository.findById(session.userId),
    ChatRepository.listByUser(session.userId),
  ]);
  const displayName = user?.givenName ?? user?.name ?? "there";

  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Your knowledge workspace
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Welcome, {displayName}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Ask questions and get clear answers from your entire knowledge base,
          using the information in all your uploaded documents.
        </p>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-foreground">
            How Lector helps
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            A simple way to turn your documents into useful answers.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="h-full">
            <CardHeader className="pb-2">
              <RiFileTextLine className="mb-2 size-5 text-muted-foreground" />
              <CardTitle>Bring your knowledge together</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs leading-5 text-muted-foreground">
                Upload documents from different sources and keep the information
                you need in one place.
              </p>
            </CardContent>
          </Card>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <RiChat3Line className="mb-2 size-5 text-muted-foreground" />
              <CardTitle>Ask questions naturally</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs leading-5 text-muted-foreground">
                Ask questions in plain language instead of searching through
                long documents manually.
              </p>
            </CardContent>
          </Card>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <RiArrowRightLine className="mb-2 size-5 text-muted-foreground" />
              <CardTitle>Get answers with context</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs leading-5 text-muted-foreground">
                Receive focused answers based on the content you have uploaded,
                not generic information.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3 sm:px-5">
            <div>
              <CardTitle>Uploaded documents</CardTitle>
            </div>
            <Badge variant="outline">{documents.length} total</Badge>
          </CardHeader>
          <CardContent className="p-0">
            {documents.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-7 text-center">
                <RiFileTextLine className="mb-2 size-6 text-muted-foreground" />
                <p className="text-sm font-medium">No documents uploaded yet</p>
                <Link
                  href="/dashboard/documentos"
                  className="mt-3 inline-flex items-center gap-2 text-xs font-medium underline underline-offset-4"
                >
                  Upload a document <RiArrowRightLine className="size-3.5" />
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {documents.slice(0, 3).map((document) => (
                  <div
                    key={document.id}
                    className="space-y-1.5 px-4 py-3 sm:px-5"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <RiFileTextLine className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate text-sm font-medium">
                          {document.nombre}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {document.processedPercentage}%
                      </span>
                    </div>
                    <Progress
                      value={document.processedPercentage}
                      aria-label={`${document.nombre} processing progress`}
                    />
                    <p className="text-xs text-muted-foreground">
                      {document.processedChunks} of {document.chunks} sections
                      prepared
                    </p>
                  </div>
                ))}
                {documents.length > 3 && (
                  <Link
                    href="/dashboard/documentos"
                    className="flex items-center justify-center gap-2 px-6 py-3 text-xs font-medium hover:bg-muted"
                  >
                    View all documents <RiArrowRightLine className="size-3.5" />
                  </Link>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b border-border px-4 py-3 sm:px-5">
            <CardTitle>Recent chats</CardTitle>
          </CardHeader>
          <CardContent className="px-4 py-5 sm:px-5">
            {chats.length === 0 ? (
              <div className="flex min-h-24 flex-col items-center justify-center text-center">
                <RiChat3Line className="mb-2 size-6 text-muted-foreground" />
                <p className="text-sm font-medium">No chats yet</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {chats.slice(0, 3).map((chat) => (
                  <Link
                    key={chat.id}
                    href="/dashboard/chat"
                    className="flex items-center gap-2 py-2 text-xs hover:text-foreground"
                  >
                    <RiChat3Line className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="truncate">{chat.title}</span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
