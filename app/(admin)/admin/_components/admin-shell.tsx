"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { api } from "@/convex/_generated/api";
import { useNow } from "@/lib/use-now";
import { UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import {
  ArrowLeft,
  Bike,
  Building2,
  FileSearch,
  LayoutDashboard,
  Package,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type React from "react";
import { LiveDot } from "./admin-ui";

type Counts = ReturnType<typeof useAdminCounts>;

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  /** Number shown on the right of the row — omit for no badge. */
  badge?: (counts: Counts) => number | null;
  /** Amber badge means "needs a human", grey means "just a count". */
  urgent?: boolean;
};

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Operations",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard },
      {
        href: "/admin/orders",
        label: "Orders",
        icon: ShoppingBag,
        badge: (c) => c?.orders.unassigned ?? null,
        urgent: true,
      },
      {
        href: "/admin/fleet",
        label: "Riders & fleet",
        icon: Bike,
        badge: (c) => c?.fleet.pendingApplications ?? null,
        urgent: true,
      },
    ],
  },
  {
    group: "Catalogue",
    items: [
      { href: "/admin/products", label: "Products", icon: Package },
      {
        href: "/admin/businesses",
        label: "Businesses",
        icon: Building2,
        badge: (c) => c?.businesses.pending ?? null,
        urgent: true,
      },
      {
        href: "/admin/documents",
        label: "Found documents",
        icon: FileSearch,
        badge: (c) => c?.documents.published ?? null,
      },
    ],
  },
  {
    group: "Money",
    items: [{ href: "/admin/finance", label: "Finance", icon: Wallet }],
  },
];

function useAdminCounts() {
  const now = useNow(30_000);
  return useQuery(api.admin.overview, { now });
}

/**
 * Admin chrome: persistent sidebar, sticky topbar, content inset.
 *
 * Sidebar badges come from a single `admin.overview` subscription, so the
 * "3 orders need a rider" signal is visible from any screen instead of only
 * after clicking into Orders.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const counts = useAdminCounts();

  const activeHref =
    NAV.flatMap((group) => group.items)
      .filter((item) =>
        item.href === "/admin"
          ? pathname === "/admin"
          : pathname.startsWith(item.href)
      )
      .sort((a, b) => b.href.length - a.href.length)[0]?.href ?? "/admin";

  const currentLabel =
    NAV.flatMap((group) => group.items).find(
      (item) => item.href === activeHref
    )?.label ?? "Overview";

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader className="border-b border-sidebar-border">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Bike className="h-4 w-4" />
            </div>
            <div className="min-w-0 group-data-[collapsible=icon]:hidden">
              <p className="truncate text-sm font-semibold leading-tight">
                10mins
              </p>
              <p className="truncate text-xs text-muted-foreground">
                Admin console
              </p>
            </div>
          </div>
        </SidebarHeader>

        <SidebarContent>
          {NAV.map((group) => (
            <SidebarGroup key={group.group}>
              <SidebarGroupLabel>{group.group}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => {
                    const count = item.badge?.(counts) ?? null;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={activeHref === item.href}
                          tooltip={item.label}
                        >
                          <Link href={item.href}>
                            <item.icon />
                            <span>{item.label}</span>
                          </Link>
                        </SidebarMenuButton>
                        {count !== null && count > 0 && (
                          <SidebarMenuBadge
                            className={
                              item.urgent
                                ? "text-amber-600 dark:text-amber-400"
                                : undefined
                            }
                          >
                            {count}
                          </SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild tooltip="Back to storefront">
                <Link href="/">
                  <ArrowLeft />
                  <span>Back to site</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="h-5" />
          <h2 className="text-sm font-medium">{currentLabel}</h2>

          <div className="ml-auto flex items-center gap-3">
            {counts && (
              <Badge
                variant="outline"
                className="hidden items-center gap-2 border-emerald-500/25 bg-emerald-500/10 text-emerald-600 sm:inline-flex dark:text-emerald-400"
              >
                <LiveDot />
                {counts.fleet.live} rider{counts.fleet.live === 1 ? "" : "s"} live
              </Badge>
            )}
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/admin/fleet">Open map</Link>
            </Button>
            <UserButton afterSignOutUrl="/" />
          </div>
        </header>

        <div className="flex-1 space-y-6 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default AdminShell;
