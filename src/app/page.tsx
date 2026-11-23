import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense } from "react";
import {
  RiArrowRightLine,
  RiChat3Line,
  RiFileTextLine,
  RiDatabase2Line,
  RiBarChartLine,
} from "@remixicon/react";

function LandingSkeleton() {
  return (
    <div className="flex flex-col items-center justify-center min-h-150">
      <Skeleton className="h-10 w-32" aria-label="Loading title" />
      <Skeleton className="mt-4 h-6 w-3/4" aria-label="Loading description" />
      <Skeleton className="mt-6 h-10 w-32" aria-label="Loading button" />
    </div>
  );
}

export default async function Home() {
  const session = await getSession();

  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-col min-h-screen bg-background text-foreground">
      <Suspense fallback={<LandingSkeleton />}>
        <main className="flex-1">
          {/* Hero */}
          <section className="px-4 py-12 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-4xl">
              <div className="text-center sm:text-left">
                <h1 className="text-4xl font-heading font-bold tracking-tight text-foreground sm:text-6xl">
                  Conversational Analytics over the ERP
                </h1>
                <p className="mt-6 max-w-2xl mx-auto sm:mx-0 sm:text-left text-xl leading-8 text-muted-foreground">
                  Ask questions about your ERP documents and databases in
                  natural language. Get answers backed by your data, with tables
                  and charts generated automatically.
                </p>
                <div className="mt-10 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-4">
                  <Link href="/auth/login">
                    <Button size="lg" className="w-full sm:w-auto">
                      Log in with Google{" "}
                      <RiArrowRightLine className="ml-2 size-5" />
                    </Button>
                  </Link>
                  <a
                    href="#features"
                    className="mt-4 sm:mt-0 text-sm font-medium text-primary underline-offset-4 hover:underline sm:ml-4"
                  >
                    Learn more
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Features */}
          <section
            id="features"
            className="px-4 py-16 sm:px-6 lg:px-8 border-y border-border"
          >
            <div className="mx-auto max-w-5xl">
              <div className="text-center">
                <h2 className="text-2xl font-heading font-semibold tracking-tight text-foreground sm:text-3xl">
                  How Lector helps
                </h2>
                <p className="mt-4 max-w-2xl mx-auto text-sm leading-6 text-muted-foreground">
                  Turn your ERP data and documents into conversational insights.
                </p>
              </div>
              <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
                <Card>
                  <CardHeader className="pb-2">
                    <RiFileTextLine className="mb-2 size-5 text-muted-foreground" />
                    <CardTitle>Upload your knowledge</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription>
                      Upload ERP documents, reports, and manuals. Each document
                      is analyzed in full and indexed for semantic search.
                    </CardDescription>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <RiDatabase2Line className="mb-2 size-5 text-muted-foreground" />
                    <CardTitle>Connect your ERP database</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription>
                      Connect your PostgreSQL ERP database. The system reads its
                      structure and answers analytical questions using live
                      data.
                    </CardDescription>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <RiBarChartLine className="mb-2 size-5 text-muted-foreground" />
                    <CardTitle>Tables and charts</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <CardDescription>
                      Every answer includes structured tables and automatic
                      charts (bar, line, pie) to visualize your ERP data.
                    </CardDescription>
                  </CardContent>
                </Card>
              </div>
            </div>
          </section>

          {/* Call to action */}
          <section className="px-4 py-16 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-3xl font-heading font-bold tracking-tight text-foreground sm:text-4xl">
                Ready to get started?
              </h2>
              <p className="mt-4 text-muted-foreground">
                Join thousands of teams organizing their ERP knowledge with
                Lector.
              </p>
              <div className="mt-10">
                <Link href="/auth/login">
                  <Button size="lg" className="w-full sm:w-auto mx-auto">
                    Log in with Google{" "}
                    <RiArrowRightLine className="ml-2 size-5" />
                  </Button>
                </Link>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-border bg-background px-4 py-8 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-5xl text-center">
            <span className="text-xs text-muted-foreground">
              Lector · Conversational Analytics over the ERP
            </span>
          </div>
        </footer>
      </Suspense>
    </div>
  );
}
