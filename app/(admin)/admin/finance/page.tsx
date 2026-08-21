"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import {
  Banknote,
  Bike,
  Building2,
  CheckCheck,
  CreditCard,
  FileSearch,
  Search,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  EmptyState,
  money,
  PageHeader,
  shortId,
  StatCard,
  StatusPill,
  TableSkeleton,
  titleCase,
} from "../_components/admin-ui";

const FILTERS = [
  { value: "owed", label: "Owed" },
  { value: "rider", label: "Riders" },
  { value: "business", label: "Businesses" },
  { value: "finder", label: "Finders" },
  { value: "paid", label: "Paid" },
] as const;

const KIND_ICON = {
  rider: Bike,
  business: Building2,
  finder: FileSearch,
} as const;

const OWED_STATUSES = ["available", "ready", "held"];

export default function AdminFinancePage() {
  const finance = useQuery(api.admin.finance);
  const payRider = useMutation(api.admin.markRiderEarningPaid);
  const paySettlement = useMutation(api.admin.markSettlementPaid);
  const payFinder = useMutation(api.admin.markFinderEarningPaid);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("owed");
  const [search, setSearch] = useState("");

  const loading = finance === undefined;
  const payouts = useMemo(() => finance?.payouts ?? [], [finance]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return payouts
      .filter((row) => {
        if (filter === "owed") return OWED_STATUSES.includes(row.status);
        if (filter === "paid") return row.status === "paid";
        return row.kind === filter;
      })
      .filter((row) => {
        if (!needle) return true;
        return [row.party, shortId(row.orderId), row.phone]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(needle));
      });
  }, [payouts, filter, search]);

  const totalOwed = finance
    ? finance.owed.riders + finance.owed.businesses + finance.owed.finders
    : 0;

  const settle = async (row: (typeof payouts)[number]) => {
    try {
      if (row.kind === "rider") {
        await payRider({ earningId: row._id as Id<"rider_earnings"> });
      } else if (row.kind === "business") {
        await paySettlement({
          settlementId: row._id as Id<"business_settlements">,
        });
      } else {
        await payFinder({ earningId: row._id as Id<"finder_earnings"> });
      }
      toast.success("Marked as paid");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to mark as paid"
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance"
        description="Revenue, outstanding payouts and settlement history across riders, vendors and finders."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Gross revenue"
          value={money(finance?.totals.grossRevenue ?? 0)}
          hint="Delivered orders only"
          icon={TrendingUp}
          loading={loading}
        />
        <StatCard
          label="Platform revenue"
          value={money(finance?.totals.platformRevenue ?? 0)}
          icon={Wallet}
          tone="positive"
          loading={loading}
        />
        <StatCard
          label="Outstanding payouts"
          value={money(totalOwed)}
          hint="Riders + vendors + finders"
          icon={Banknote}
          tone={totalOwed > 0 ? "warning" : "default"}
          loading={loading}
        />
        <StatCard
          label="Payments"
          value={`${finance?.totals.mobileMoneyPaid ?? 0} MoMo`}
          hint={`${finance?.totals.cashPaid ?? 0} cash · ${
            finance?.totals.failedPayments ?? 0
          } failed`}
          icon={CreditCard}
          tone={(finance?.totals.failedPayments ?? 0) > 0 ? "danger" : "default"}
          loading={loading}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {(
          [
            { key: "riders", label: "Riders", icon: Bike },
            { key: "businesses", label: "Businesses", icon: Building2 },
            { key: "finders", label: "Finders", icon: FileSearch },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <Card key={key}>
            <CardContent className="flex items-center justify-between gap-4 p-5">
              <div className="space-y-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  {label}
                </p>
                <p className="text-xl font-semibold tabular-nums">
                  {money(finance?.owed[key] ?? 0)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {money(finance?.paid[key] ?? 0)} already paid out
                </p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Payout ledger</CardTitle>
              <CardDescription>
                Mark a line as paid once the MoMo transfer clears.
              </CardDescription>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Tabs
                value={filter}
                onValueChange={(value) =>
                  setFilter(value as (typeof FILTERS)[number]["value"])
                }
              >
                <TabsList>
                  {FILTERS.map((option) => (
                    <TabsTrigger key={option.value} value={option.value}>
                      {option.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <div className="relative w-full sm:w-56">
                <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Party or order"
                  className="pl-8"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <TableSkeleton rows={6} cols={6} />
          ) : visible.length === 0 ? (
            <EmptyState
              icon={CheckCheck}
              title="Nothing outstanding"
              description="No payout line matches this filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Payee</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead>Earned</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((row) => {
                    const Icon = KIND_ICON[row.kind];
                    const payable =
                      row.status === "available" || row.status === "ready";
                    return (
                      <TableRow key={`${row.kind}-${row._id}`}>
                        <TableCell>
                          <p className="font-medium">{row.party}</p>
                          {row.phone && (
                            <p className="text-xs text-muted-foreground">
                              {row.phone}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          <span className="flex items-center gap-1.5">
                            <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                            {titleCase(row.kind)}
                          </span>
                        </TableCell>
                        <TableCell className="text-sm">
                          {shortId(row.orderId)}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(row.earnedAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          <StatusPill status={row.status} />
                        </TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {money(row.amount)}
                        </TableCell>
                        <TableCell className="text-right">
                          {payable ? (
                            <Button size="sm" onClick={() => settle(row)}>
                              <CheckCheck className="mr-1.5 h-4 w-4" />
                              Mark paid
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {row.status === "paid" ? "Settled" : "—"}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
