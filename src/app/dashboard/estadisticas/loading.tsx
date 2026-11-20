import { Skeleton } from "@/components/ui/skeleton";

export default function EstadisticasLoading() {
  return (
    <div className="space-y-8">
      <section className="border-b border-border pb-6">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-12 w-full max-w-2xl" />
      </section>
      <div className="grid gap-4 md:grid-cols-12">
        <div className="md:col-span-4 lg:col-span-3">
          <Skeleton className="h-96 w-full" />
        </div>
        <div className="md:col-span-8 lg:col-span-9">
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
