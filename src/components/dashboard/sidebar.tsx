"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSidebarStore } from "@/store/useSidebarStore";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import {
  RiBarChartLine,
  RiChat3Line,
  RiFileLine,
  RiHomeLine,
  RiLogoutBoxLine,
} from "@remixicon/react";

interface SidebarItem {
  href: string;
  label: string;
  icon: React.ElementType;
  disabled?: boolean;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { href: "/dashboard", label: "Home", icon: RiHomeLine },
  { href: "/dashboard/documentos", label: "Documents", icon: RiFileLine },
  { href: "/dashboard/chat", label: "Chat", icon: RiChat3Line },
  { href: "/dashboard/estadisticas", label: "Statistics", icon: RiBarChartLine },
];

export default function Sidebar() {
  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [hydrated, setHydrated] = React.useState(false);

  const storeCollapsed = useSidebarStore((state) => state.collapsed);
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);
  const collapsed = hydrated ? storeCollapsed : false;
  const pathname = usePathname();

  React.useEffect(() => {
    // Hydrate after mounting so the server-rendered HTML (expanded sidebar)
    // matches the first client render, avoiding a hydration mismatch. The
    // persisted preference is applied once hydration completes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true);
  }, []);
  const isCollapsed = isMobile ? !mobileOpen : collapsed;

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === href;
    return pathname.startsWith(href);
  };

  return (
    <>
      <aside
        className={cn(
          "shrink-0 h-screen border-r border-sidebar-border bg-sidebar transition-all duration-300",
          isMobile
            ? mobileOpen
              ? "fixed left-0 top-0 z-20 w-64 translate-x-0"
              : "relative w-13 translate-x-0"
            : collapsed
              ? "w-16"
              : "w-64",
        )}
      >
        <div className="flex h-full flex-col">
          <div className="flex h-12 items-center justify-between border-b border-sidebar-border px-4">
            {!isCollapsed ? (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-sidebar-foreground tracking-tight">
                  Lector
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-center">
                <span className="text-xs font-bold text-sidebar-foreground">
                  L
                </span>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                if (isMobile) {
                  setMobileOpen((prev) => !prev);
                } else {
                  setCollapsed(!collapsed);
                }
              }}
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <span className="sr-only">
                {isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              </span>
              <RiHomeLine size={18} />
            </Button>
          </div>

          <nav className="flex-1 space-y-1 p-2" aria-label="Main menu">
            {SIDEBAR_ITEMS.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              const itemClassName = cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                item.disabled
                  ? "cursor-not-allowed text-sidebar-foreground/50"
                  : active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              );
              return item.disabled ? (
                <div
                  key={item.label}
                  className={itemClassName}
                  aria-disabled="true"
                >
                  <Icon
                    size={18}
                    className={cn("shrink-0", isCollapsed && "mx-auto")}
                  />
                  {!isCollapsed && (
                    <span className="font-medium">{item.label}</span>
                  )}
                </div>
              ) : (
                <Link
                  key={item.label}
                  href={item.href}
                  className={itemClassName}
                >
                  <Icon
                    size={18}
                    className={cn("shrink-0", isCollapsed && "mx-auto")}
                  />
                  {!isCollapsed && (
                    <span className="font-medium">{item.label}</span>
                  )}
                </Link>
              );
            })}
          </nav>

          <Separator className="my-2" />

          <div className="p-2">
            <a
              href="/auth/logout"
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
            >
              <RiLogoutBoxLine size={18} className="shrink-0" />
              {!isCollapsed && <span className="font-medium">Log out</span>}
            </a>
          </div>
        </div>
      </aside>

      {isMobile && mobileOpen && (
        <div
          className="fixed inset-0 z-10 bg-black/50 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
    </>
  );
}
