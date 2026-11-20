import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { BarChartDemo } from "@/components/dashboard/estadisticas/bar-chart";
import { LineChartDemo } from "@/components/dashboard/estadisticas/line-chart";
import { PieChartDemo } from "@/components/dashboard/estadisticas/pie-chart";

export default async function EstadisticasPage() {
  const session = await getSession();
  if (!session) {
    redirect("/auth/login");
  }

  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <p className="mb-2 text-xs font-medium uppercase tracking-widest text-muted-foreground">
          Analytics
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Statistics
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          Overview of your knowledge base activity and document distribution.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="h-full">
          <CardHeader className="pb-2">
            <CardTitle>Documents by type</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <PieChartDemo />
            </Suspense>
          </CardContent>
        </Card>

        <Card className="h-full">
          <CardHeader className="pb-2">
            <CardTitle>Uploads per month</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <BarChartDemo />
            </Suspense>
          </CardContent>
        </Card>

        <Card className="h-full">
          <CardHeader className="pb-2">
            <CardTitle>Daily visits</CardTitle>
          </CardHeader>
          <CardContent>
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <LineChartDemo />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
