"use client";

import { Pie, PieChart } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const pieData = [
  { name: "PDF", value: 45, fill: "var(--chart-1)" },
  { name: "DOCX", value: 30, fill: "var(--chart-2)" },
  { name: "TXT", value: 15, fill: "var(--chart-3)" },
  { name: "Markdown", value: 10, fill: "var(--chart-4)" },
];

const chartConfig = {
  pdf: { label: "PDF", color: "var(--chart-1)" },
  docx: { label: "DOCX", color: "var(--chart-2)" },
  txt: { label: "TXT", color: "var(--chart-3)" },
  markdown: { label: "Markdown", color: "var(--chart-4)" },
} satisfies ChartConfig;

export function PieChartDemo() {
  const total = pieData.reduce((acc, item) => acc + item.value, 0);

  return (
    <ChartContainer config={chartConfig} className="w-full h-[320px]">
      <PieChart>
        <Pie
          dataKey="value"
          nameKey="name"
          data={pieData}
          cx="50%"
          cy="50%"
          innerRadius={60}
          outerRadius={80}
          fill="#8884d8"
          label
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelKey="value"
              formatter={(value) => {
                const num = typeof value === "number" ? value : 0;
                return `${((num / total) * 100).toFixed(1)}%`;
              }}
            />
          }
        />
      </PieChart>
    </ChartContainer>
  );
}
