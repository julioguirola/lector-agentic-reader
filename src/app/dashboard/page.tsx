import Link from "next/link"
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  RiCalendarLine,
  RiUserLine,
  RiFileLine,
  RiShieldLine,
} from "@remixicon/react"

type StatCardProps = {
  title: string
  value: React.ReactNode
  description: string
  icon: React.ElementType
  badgeLabel: string
  badgeVariant: "default" | "secondary" | "outline"
  href: string
}

export default function DashboardPage() {
  const stats: StatCardProps[] = [
    {
      title: "Users",
      value: <span className="text-2xl font-bold">—</span>,
      description: "Users registered on the platform",
      icon: RiUserLine,
      badgeLabel: "View all",
      badgeVariant: "default",
      href: "/dashboard/usuarios",
    },
    {
      title: "Active sessions",
      value: <span className="text-2xl font-bold">—</span>,
      description: "User sessions started recently",
      icon: RiFileLine,
      badgeLabel: "Manage",
      badgeVariant: "outline",
      href: "/dashboard/sesiones",
    },
    {
      title: "Security",
      value: <span className="text-2xl font-bold">—</span>,
      description: "Authentication and access status",
      icon: RiShieldLine,
      badgeLabel: "Configure",
      badgeVariant: "secondary",
      href: "/dashboard/ajustes",
    },
    {
      title: "Last access",
      value: <span className="text-2xl font-bold">—</span>,
      description: "Date and time of your last session",
      icon: RiCalendarLine,
      badgeLabel: "History",
      badgeVariant: "outline",
      href: "/dashboard/sesiones",
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Welcome back. Here is a summary of your activity.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.title} className="flex flex-col h-full">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
            <CardAction>
              <Badge variant={stat.badgeVariant}>
                <Link href={stat.href}>{stat.badgeLabel}</Link>
              </Badge>
            </CardAction>
          </CardHeader>
            <CardContent>
              <div className="flex items-end gap-2 pt-1">
                {stat.value}
              </div>
              <p className="text-xs text-muted-foreground">
                {stat.description}
              </p>
            </CardContent>
            <CardFooter className="pt-2">
              <div className="flex items-center gap-2">
                <stat.icon className="size-4 text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground">
                  Go to {stat.title.toLowerCase()}
                </span>
              </div>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  )
}
