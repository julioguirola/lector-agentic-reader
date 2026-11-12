import { Skeleton } from "@/components/ui/skeleton";

type DashboardLoadingSkeletonProps = {
  variant?: "home" | "documents" | "chat";
};

function PageIntroSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-4 w-56 max-w-full" />
    </div>
  );
}

function DocumentsLoadingSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading documents">
      <PageIntroSkeleton />
      <Skeleton className="h-24 w-full" />
      <div className="overflow-hidden rounded-md border border-input">
        <div className="grid grid-cols-4 gap-4 border-b border-input p-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-4 w-20 max-w-full" />
          ))}
        </div>
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="grid grid-cols-4 items-center gap-4 border-b border-input p-4 last:border-b-0"
          >
            <Skeleton className="h-4 w-40 max-w-full" />
            <Skeleton className="mx-auto h-4 w-10" />
            <Skeleton className="ml-auto h-2 w-24 max-w-full" />
            <Skeleton className="ml-auto h-8 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ChatLoadingSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading chat">
      <PageIntroSkeleton />
      <div className="grid h-[calc(100dvh-11rem)] min-h-0 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="rounded-md border border-border p-4">
          <div className="mb-4 flex items-center justify-between">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="size-6" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-8 w-full" />
            ))}
          </div>
        </div>
        <div className="flex min-h-0 flex-col rounded-md border border-border p-4 sm:p-6">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-8 w-24" />
          </div>
          <div className="flex flex-1 flex-col justify-end gap-4 py-6">
            <Skeleton className="h-12 w-3/5 self-end" />
            <Skeleton className="h-16 w-4/5" />
          </div>
          <div className="flex gap-2 border-t border-border pt-4">
            <Skeleton className="h-16 flex-1" />
            <Skeleton className="size-10" />
          </div>
        </div>
      </div>
    </div>
  );
}

function HomeLoadingSkeleton() {
  return (
    <div className="space-y-8" aria-label="Loading workspace">
      <section className="space-y-3 border-b border-border pb-6">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-12 w-full max-w-2xl" />
      </section>
      <section className="space-y-4">
        <div className="space-y-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-32 w-full" />
          ))}
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}

export default function DashboardLoadingSkeleton({
  variant = "home",
}: DashboardLoadingSkeletonProps) {
  if (variant === "documents") return <DocumentsLoadingSkeleton />;
  if (variant === "chat") return <ChatLoadingSkeleton />;
  return <HomeLoadingSkeleton />;
}
