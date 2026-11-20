"use client";

import React, { Suspense } from "react";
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
import { DatabaseManager } from "@/components/dashboard/estadisticas/database-manager";
import { DatabaseChat } from "@/components/dashboard/estadisticas/database-chat";

export function EstadisticasClient() {
  const [selectedDatabaseId, setSelectedDatabaseId] =
    React.useState<string | null>(null);
  const [selectedDatabaseName, setSelectedDatabaseName] =
    React.useState<string | null>(null);
  const [chatId, setChatId] = React.useState<string | null>(null);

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
          Overview of your knowledge base activity and connected databases.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-12">
        <div className="md:col-span-4 lg:col-span-3 space-y-4">
          <Suspense fallback={<DatabaseManagerLoading />}>
            <DatabaseManager
              onDatabaseSelect={({
                databaseId,
                databaseName,
                chatId,
              }: {
                databaseId: string;
                databaseName: string | null;
                chatId: string | null;
              }) => {
                setSelectedDatabaseId(databaseId);
                setSelectedDatabaseName(databaseName);
                setChatId(chatId);
              }}
            />
          </Suspense>
        </div>

        <div className="md:col-span-8 lg:col-span-9">
          {selectedDatabaseId ? (
            <DatabaseChat
              databaseId={selectedDatabaseId}
              databaseName={selectedDatabaseName ?? "Database"}
              chatId={chatId}
              onChatChange={setChatId}
            />
          ) : (
            <DatabaseChatPlaceholder />
          )}
        </div>
      </div>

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

function DatabaseManagerLoading() {
  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-40 w-full" />
      </CardContent>
    </Card>
  );
}

function DatabaseChatPlaceholder() {
  return (
    <Card>
      <CardContent className="p-6 flex flex-col items-center justify-center text-center">
        <div className="mb-4 opacity-50">
          <svg className="mx-auto size-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
        <p className="text-sm text-muted-foreground">
          Select a database from the left panel to start asking questions.
        </p>
      </CardContent>
    </Card>
  );
}
