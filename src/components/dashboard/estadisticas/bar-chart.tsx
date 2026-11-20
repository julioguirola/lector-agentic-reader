"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const barData = [
  { month: "Jan", uploads: 120 },
  { month: "Feb", uploads: 180 },
  { month: "Mar", uploads: 150 },
  { month: "Apr", uploads: 220 },
  { month: "May", uploads: 190 },
  { month: "Jun", uploads: 250 },
];

const chartConfig = {
  uploads: { label: "Uploads", color: "var(--chart-1)" },
} satisfies ChartConfig;

export function BarChartDemo() {
  return (
    <ChartContainer config={chartConfig} className="w-full h-[320px]">
      <BarChart data={barData}>
        <CartesianGrid vertical={true} horizontal={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} width={40} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar dataKey="uploads" fill="var(--color-uploads)" radius={4} />
      </BarChart>
    </ChartContainer>
  );
}
