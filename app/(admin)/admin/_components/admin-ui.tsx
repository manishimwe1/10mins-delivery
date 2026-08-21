"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import type React from "react";

/** Shared presentation primitives for the admin panel. */

export const money = (amount: number) =>
  `${Math.round(amount).toLocaleString()} Rwf`;

export const shortId = (id: string) => `ORD-${id.slice(-6).toUpperCase()}`;

export const titleCase = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

const ORDER_STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
  confirmed: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25",
  preparing: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25",
  ready_for_pickup: "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/25",
  picked_up: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25",
  out_for_delivery: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25",
  delivered: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  cancelled: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",

  paid: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  failed: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",

  active: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  suspended: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",

  live: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  idle: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
  offline: "bg-muted text-muted-foreground border-border",

  available: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  held: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25",
  ready: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25",
  refunded: "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/25",

  published: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/25",
  claimed: "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/25",
  in_delivery: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/25",
  returned: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25",
  removed: "bg-muted text-muted-foreground border-border",
};

export function StatusPill({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium capitalize",
        ORDER_STATUS_STYLES[status] ?? "bg-muted text-muted-foreground",
        className
      )}
    >
      {status.replaceAll("_", " ")}
    </Badge>
  );
}

/** A pulsing dot — used wherever "this number is live" needs saying visually. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative flex h-2 w-2", className)}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-70" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  loading = false,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "positive" | "warning" | "danger" | "info";
  loading?: boolean;
}) {
  const toneClass = {
    default: "text-foreground",
    positive: "text-emerald-600 dark:text-emerald-400",
    warning: "text-amber-600 dark:text-amber-400",
    danger: "text-rose-600 dark:text-rose-400",
    info: "text-sky-600 dark:text-sky-400",
  }[tone];

  return (
    <Card className="border-border/60 bg-card/60 backdrop-blur-sm transition-colors hover:border-border">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="truncate text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </p>
            {loading ? (
              <Skeleton className="h-8 w-24" />
            ) : (
              <p className={cn("text-2xl font-semibold tabular-nums", toneClass)}>
                {value}
              </p>
            )}
            {hint && !loading && (
              <p className="text-xs text-muted-foreground">{hint}</p>
            )}
          </div>
          {Icon && (
            <div className="rounded-lg bg-muted/60 p-2">
              <Icon className={cn("h-5 w-5", toneClass)} />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-12 text-center">
      {Icon && <Icon className="h-8 w-8 text-muted-foreground/60" />}
      <p className="font-medium">{title}</p>
      {description && (
        <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      )}
      {action}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex gap-3">
          {Array.from({ length: cols }).map((__, colIndex) => (
            <Skeleton
              key={colIndex}
              className={cn("h-9 flex-1", colIndex === 0 && "max-w-[220px]")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
