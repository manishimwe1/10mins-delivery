"use client";

import FleetMap, { type FleetRider } from "@/components/admin/fleet-map";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/convex/_generated/api";
import { useNow } from "@/lib/use-now";
import { useQuery } from "convex/react";
import {
  AlertTriangle,
  ArrowRight,
  Bike,
  Building2,
  Clock,
  FileSearch,
  Package,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import {
  EmptyState,
  LiveDot,
  money,
  PageHeader,
  shortId,
  StatCard,
  StatusPill,
  TableSkeleton,
} from "./_components/admin-ui";

export default function AdminOverviewPage() {
  const now = useNow(10_000);

  const overview = useQuery(api.admin.overview, { now });
  const fleet = useQuery(api.admin.fleet, { now });
  const orders = useQuery(api.orders.getAdminOrders);

  const loading = overview === undefined;

  const mapRiders: FleetRider[] = useMemo(
    () =>
      (fleet ?? [])
        .filter((rider) => rider.location !== null)
        .map((rider) => ({
          _id: rider._id,
          name: rider.name,
          presence: rider.presence,
          vehicleType: rider.vehicleType,
          location: rider.location,
          activeDeliveries: rider.activeDeliveries,
          currentOrder: rider.currentOrder
            ? {
                destination: rider.currentOrder.destination,
                destinationLabel: rider.currentOrder.destinationLabel,
              }
            : null,
        })),
    [fleet]
  );

  const recentOrders = useMemo(() => (orders ?? []).slice(0, 8), [orders]);

  const needsAttention = useMemo(() => {
    if (!overview) return [];
    const items: { label: string; count: number; href: string }[] = [];
    if (overview.orders.unassigned > 0)
      items.push({
        label: "orders paid but waiting on a rider",
        count: overview.orders.unassigned,
        href: "/admin/orders",
      });
    if (overview.fleet.pendingApplications > 0)
      items.push({
        label: "courier applications to review",
        count: overview.fleet.pendingApplications,
        href: "/admin/fleet",
      });
    if (overview.businesses.pending > 0)
      items.push({
        label: "businesses awaiting approval",
        count: overview.businesses.pending,
        href: "/admin/businesses",
      });
    if (overview.orders.awaitingPayment > 0)
      items.push({
        label: "open orders with unsettled payment",
        count: overview.orders.awaitingPayment,
        href: "/admin/orders",
      });
    return items;
  }, [overview]);

  const completionRate =
    overview && overview.orders.total > 0
      ? (overview.orders.delivered / overview.orders.total) * 100
      : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Everything moving through the platform right now."
        actions={
          <Button asChild size="sm">
            <Link href="/admin/fleet">
              <Bike className="mr-2 h-4 w-4" />
              Live fleet
            </Link>
          </Button>
        }
      />

      {needsAttention.length > 0 && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
              <div className="space-y-1 text-sm">
                <p className="font-medium">Needs your attention</p>
                <ul className="space-y-0.5 text-muted-foreground">
                  {needsAttention.map((item) => (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        className="underline-offset-4 hover:underline"
                      >
                        <span className="font-semibold text-foreground">
                          {item.count}
                        </span>{" "}
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Open orders"
          value={overview?.orders.open ?? 0}
          hint={`${overview?.orders.pending ?? 0} not confirmed yet`}
          icon={ShoppingCart}
          tone="info"
          loading={loading}
        />
        <StatCard
          label="Riders live"
          value={overview?.fleet.live ?? 0}
          hint={`${overview?.fleet.total ?? 0} on the roster`}
          icon={Bike}
          tone="positive"
          loading={loading}
        />
        <StatCard
          label="Revenue"
          value={money(overview?.revenue.gross ?? 0)}
          hint={`${money(overview?.revenue.platform ?? 0)} platform share`}
          icon={Wallet}
          loading={loading}
        />
        <StatCard
          label="Today"
          value={overview?.orders.today ?? 0}
          hint={`${overview?.orders.todayDelivered ?? 0} delivered · ${money(
            overview?.revenue.today ?? 0
          )}`}
          icon={Clock}
          tone="warning"
          loading={loading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <LiveDot />
                Fleet right now
              </CardTitle>
              <CardDescription>
                {mapRiders.length} rider{mapRiders.length === 1 ? "" : "s"}{" "}
                reporting a position
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/fleet">
                Full map <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <FleetMap riders={mapRiders} className="h-[320px] w-full rounded-none border-0 border-t" />
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4" />
                Delivery health
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Completion rate</span>
                  <span className="font-medium tabular-nums">
                    {completionRate.toFixed(1)}%
                  </span>
                </div>
                <Progress value={completionRate} className="h-2" />
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Average order</span>
                <span className="font-medium tabular-nums">
                  {money(overview?.revenue.averageOrderValue ?? 0)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Cancelled</span>
                <span className="font-medium tabular-nums">
                  {overview?.orders.cancelled ?? 0}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Customers</span>
                <span className="font-medium tabular-nums">
                  {overview?.customers ?? 0}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Marketplace</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Link
                href="/admin/businesses"
                className="flex items-center justify-between rounded-md p-2 -m-2 hover:bg-muted/60"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" />
                  Businesses
                </span>
                <span className="tabular-nums">
                  {overview?.businesses.active ?? 0} active
                  {(overview?.businesses.pending ?? 0) > 0 && (
                    <span className="ml-2 text-amber-600 dark:text-amber-400">
                      +{overview?.businesses.pending} pending
                    </span>
                  )}
                </span>
              </Link>
              <Link
                href="/admin/documents"
                className="flex items-center justify-between rounded-md p-2 -m-2 hover:bg-muted/60"
              >
                <span className="flex items-center gap-2">
                  <FileSearch className="h-4 w-4 text-muted-foreground" />
                  Found documents
                </span>
                <span className="tabular-nums">
                  {overview?.documents.published ?? 0} live ·{" "}
                  {overview?.documents.returned ?? 0} returned
                </span>
              </Link>
              <Link
                href="/admin/products"
                className="flex items-center justify-between rounded-md p-2 -m-2 hover:bg-muted/60"
              >
                <span className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  Catalogue
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle className="text-base">Latest orders</CardTitle>
            <CardDescription>The eight most recent, newest first.</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/orders">
              All orders <ArrowRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {orders === undefined ? (
            <TableSkeleton rows={5} cols={5} />
          ) : recentOrders.length === 0 ? (
            <EmptyState
              icon={ShoppingCart}
              title="No orders yet"
              description="Orders placed on the storefront will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Rider</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((order) => (
                    <TableRow key={order._id}>
                      <TableCell className="font-medium">
                        {shortId(order._id)}
                      </TableCell>
                      <TableCell className="text-sm">
                        {order.customerName}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {order.riderName ?? "Unassigned"}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={order.status} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {money(order.totalAmount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
