"use client";

import { Line, LineChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const lineData = [
  { date: "Oct 21", visits: 300 },
  { date: "Oct 22", visits: 420 },
  { date: "Oct 23", visits: 380 },
  { date: "Oct 24", visits: 510 },
  { date: "Oct 25", visits: 460 },
  { date: "Oct 26", visits: 590 },
  { date: "Oct 27", visits: 540 },
  { date: "Oct 28", visits: 680 },
  { date: "Oct 29", visits: 620 },
  { date: "Oct 30", visits: 750 },
];

const chartConfig = {
  visits: { label: "Visits", color: "var(--chart-2)" },
} satisfies ChartConfig;

export function LineChartDemo() {
  return (
    <ChartContainer config={chartConfig} className="w-full h-[320px]">
      <LineChart data={lineData}>
        <CartesianGrid vertical={true} horizontal={false} />
        <XAxis dataKey="date" tickLine={false} axisLine={false} />
        <YAxis tickLine={false} axisLine={false} width={40} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Line
          type="monotone"
          dataKey="visits"
          stroke="var(--color-visits)"
          strokeWidth={2}
          dot={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
