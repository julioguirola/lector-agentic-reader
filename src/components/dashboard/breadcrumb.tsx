"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { RiArrowRightSLine } from "@remixicon/react";

export default function DashboardBreadcrumb() {
  const pathname = usePathname();

  const segments: string[] = pathname.split("/").filter(Boolean);
  const breadcrumbItems: Record<string, string> = {
    "/dashboard": "Home",
    "/dashboard/documentos": "Documents",
    "/dashboard/chat": "Chat",
    "/dashboard/settings": "Settings",
  };

  const items: { label: string; href: string; isLast: boolean }[] =
    segments.map((segment, index) => {
      const href = "/" + segments.slice(0, index + 1).join("/");
      return {
        label: breadcrumbItems[href] ?? segment,
        href,
        isLast: index === segments.length - 1,
      };
    });

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {items.map((item) => (
          <React.Fragment key={item.href}>
            <BreadcrumbItem>
              {item.isLast ? (
                <BreadcrumbPage>{item.label}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink href={item.href}>{item.label}</BreadcrumbLink>
              )}
            </BreadcrumbItem>
            {!item.isLast && (
              <BreadcrumbSeparator>
                <RiArrowRightSLine />
              </BreadcrumbSeparator>
            )}
          </React.Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
