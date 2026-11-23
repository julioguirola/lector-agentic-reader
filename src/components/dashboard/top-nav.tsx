"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RiChat3Line, RiHomeLine, RiSettingsLine } from "@remixicon/react";
import { cn } from "@/lib/utils";

interface TopNavItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

const TOP_NAV_ITEMS: TopNavItem[] = [
  { href: "/dashboard", label: "Home", icon: RiHomeLine },
  { href: "/dashboard/chat", label: "Chat", icon: RiChat3Line },
  { href: "/dashboard/settings", label: "Settings", icon: RiSettingsLine },
];

export default function TopNav() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === href;
    return pathname.startsWith(href);
  };

  return (
    <nav className="flex items-center gap-3" aria-label="Main navigation">
      {TOP_NAV_ITEMS.map((item) => {
        const active = isActive(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.label}
            href={item.href}
            className={cn(
              "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
            )}
          >
            <Icon size={16} className="shrink-0" />
            <span className="font-medium">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
