"use client";

import { Line, LineChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { ChartData } from "./chart-data";

export function LineChartDemo({ data }: { data: ChartData | null }) {
  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        No line chart data available.
      </div>
    );
  }

  const chartConfig = {
    [data.yKey]: { label: data.yLabel, color: "var(--chart-2)" },
  } satisfies ChartConfig;

  const yMax = Math.max(
    0,
    ...data.rows.map(
      (row) => Number((row as Record<string, unknown>)[data.yKey]) || 0,
    ),
  );
  const yDomain = yMax > 0 ? [0, yMax * 1.5] : undefined;

  return (
    <ChartContainer config={chartConfig} className="min-h-72 w-full">
      <LineChart data={data.rows} margin={{ bottom: 56 }}>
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
        <Line
          type="monotone"
          dataKey={data.yKey}
          stroke="var(--chart-2)"
          strokeWidth={2}
          dot
        />
      </LineChart>
    </ChartContainer>
  );
}
