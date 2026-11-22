"use client";

import { useMemo } from "react";
import { Pie, PieChart } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { ChartData } from "./chart-data";

export function PieChartDemo({ data }: { data: ChartData | null }) {
  if (!data) {
    return <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">No pie chart data available.</div>;
  }

  const pieData = useMemo(
    () =>
      data.rows.map((row, index) => ({
        name: String(row[data.xKey]),
        value: Number(row[data.yKey]),
        fill: `var(--chart-${(index % 5) + 1})`,
      })),
    [data.rows, data.xKey, data.yKey],
  );

  const total = useMemo(
    () => pieData.reduce((sum, item) => sum + item.value, 0),
    [pieData],
  );

  const chartConfig = useMemo(
    () =>
      pieData.reduce((config, item) => {
        config[item.name] = { label: item.name, color: item.fill };
        return config;
      }, {} as ChartConfig),
    [pieData],
  );

  const tooltipContent = useMemo(
    () => (
      <ChartTooltipContent
        labelKey="value"
        formatter={(value) =>
          `${(((typeof value === "number" ? value : 0) / total) * 100).toFixed(1)}%`
        }
      />
    ),
    [total],
  );

  return (
    <div className="flex w-full items-center justify-center gap-8">
      <div className="flex items-center justify-center">
        <ChartContainer config={chartConfig} className="min-h-[420px] w-full max-w-[360px]">
          <PieChart>
            <Pie
              dataKey="value"
              nameKey="name"
              data={pieData}
              cx="50%"
              cy="50%"
              innerRadius={70}
              outerRadius={100}
            />
            <ChartTooltip content={tooltipContent} />
          </PieChart>
        </ChartContainer>
      </div>

      <div className="flex flex-col gap-2">
        {pieData.map((item) => (
          <div
            key={item.name}
            className="flex items-center gap-2 text-sm"
          >
            <div
              className="h-2 w-2 shrink-0 rounded-xs"
              style={{ backgroundColor: item.fill }}
            />
            <span className="text-foreground">{item.name}</span>
            <span className="text-muted-foreground tabular-nums">
              ({item.value.toLocaleString()})
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
