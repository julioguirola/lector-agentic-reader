import DashboardBreadcrumb from "@/components/dashboard/breadcrumb";
import TopNav from "@/components/dashboard/top-nav";
import SessionStatus from "@/components/dashboard/session-status";
import DashboardLoadingSkeleton from "@/components/dashboard/loading-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { Suspense } from "react";

type DashboardLayoutProps = {
  children: React.ReactNode;
};

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <div className="flex h-screen w-full bg-background">
      <div className="flex-1 flex flex-col min-h-0 min-w-0">
        <header className="flex h-12 items-center justify-between border-b border-background bg-background px-4 sm:px-6 shrink-0 z-10">
          <DashboardBreadcrumb />
          <div className="flex-1 flex items-center justify-center">
            <TopNav />
          </div>
          <Suspense
            fallback={
              <Skeleton className="h-8 w-28" aria-label="Loading account" />
            }
          >
            <SessionStatus />
          </Suspense>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto bg-background">
          <div className="mx-auto max-w-[1800px] px-6 py-4 sm:px-6 lg:px-8">
            <div className="flex flex-col gap-4">
              <Suspense fallback={<DashboardLoadingSkeleton />}>
                {children}
              </Suspense>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
