"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { RiFileLine, RiHomeLine, RiLogoutBoxLine } from "@remixicon/react";

interface SidebarItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { href: "/dashboard", label: "Home", icon: RiHomeLine },
  { href: "/dashboard/documentos", label: "Documentos", icon: RiFileLine },
];

export default function Sidebar() {
  const [collapsed, setCollapsed] = React.useState(false);
  const isMobile = useIsMobile();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const pathname = usePathname();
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
              : "relative w-16 translate-x-0"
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
                  setCollapsed((prev) => !prev);
                }
              }}
              aria-label={
                isCollapsed
                  ? "Expandir barra lateral"
                  : "Colapsar barra lateral"
              }
            >
              <span className="sr-only">
                {isCollapsed
                  ? "Expandir barra lateral"
                  : "Colapsar barra lateral"}
              </span>
              <RiHomeLine size={18} />
            </Button>
          </div>

          <nav className="flex-1 space-y-1 p-2" aria-label="Menú principal">
            {SIDEBAR_ITEMS.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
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
            <Link
              href="/auth/logout"
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors"
            >
              <RiLogoutBoxLine size={18} className="shrink-0" />
              {!isCollapsed && (
                <span className="font-medium">Cerrar sesión</span>
              )}
            </Link>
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
