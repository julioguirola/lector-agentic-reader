"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ChartData } from "./chart-data";

export function BarChartDemo({ data }: { data: ChartData | null }) {
  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        No bar chart data available.
      </div>
    );
  }

  const chartConfig = {
    [data.yKey]: { label: data.yLabel, color: "var(--chart-1)" },
  } satisfies ChartConfig;

  const barData = data.rows.map((row, index) => ({
    ...row,
    fill: `var(--chart-${(index % 5) + 1})`,
  }));

  const yMax = Math.max(
    0,
    ...data.rows.map(
      (row) => Number((row as Record<string, unknown>)[data.yKey]) || 0,
    ),
  );
  const yDomain = yMax > 0 ? [0, yMax * 1.5] : undefined;

  return (
    <ChartContainer config={chartConfig} className="min-h-72 w-full">
      <BarChart data={barData} margin={{ bottom: 56 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey={data.xKey}
          tickLine={false}
          axisLine={false}
          tickMargin={6}
          interval={0}
          minTickGap={0}
          tick={{ fontSize: 9, angle: -45, textAnchor: "end" }}
          tickFormatter={(value) =>
            String(value).startsWith("1") && !String(value).includes(".")
              ? new Date(Number(value)).getUTCFullYear().toString()
              : String(value)
          }
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={80}
          domain={yDomain}
          tickFormatter={(value) => Number(value).toLocaleString()}
          label={{ value: data.yLabel, angle: -90, position: "insideLeft" }}
        />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey={data.yKey} fill="fill" radius={4} />
      </BarChart>
    </ChartContainer>
  );
}
