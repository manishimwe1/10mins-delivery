"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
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
import { useNow } from "@/lib/use-now";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Eye, MapPin, Phone, Search, ShoppingCart } from "lucide-react";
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

type AdminOrder = FunctionReturnType<typeof api.orders.getAdminOrders>[number];

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash on delivery",
  mobile_money: "Mobile money",
};

const OPEN_STATUSES = [
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
];

const FILTERS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "unassigned", label: "Needs rider" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
] as const;

const formatAddress = (a: AdminOrder["deliveryAddress"]) =>
  [a.street, a.city, a.zipCode].filter(Boolean).join(", ");

export default function AdminOrdersPage() {
  const now = useNow(30_000);

  const ordersData = useQuery(api.orders.getAdminOrders);
  const fleet = useQuery(api.admin.fleet, { now });
  const assignRider = useMutation(api.orders.assignRider);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]["value"]>("open");
  const [search, setSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);

  const orders = useMemo(() => ordersData ?? [], [ordersData]);
  const riders = useMemo(() => fleet ?? [], [fleet]);
  const loading = ordersData === undefined;

  const counts = useMemo(
    () => ({
      open: orders.filter((o) => OPEN_STATUSES.includes(o.status)).length,
      unassigned: orders.filter(
        (o) => OPEN_STATUSES.includes(o.status) && !o.deliveryPartnerId
      ).length,
      unpaid: orders.filter(
        (o) => OPEN_STATUSES.includes(o.status) && o.paymentStatus !== "paid"
      ).length,
      delivered: orders.filter((o) => o.status === "delivered").length,
    }),
    [orders]
  );

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return orders
      .filter((order) => {
        if (filter === "open") return OPEN_STATUSES.includes(order.status);
        if (filter === "unassigned")
          return OPEN_STATUSES.includes(order.status) && !order.deliveryPartnerId;
        if (filter === "delivered") return order.status === "delivered";
        if (filter === "cancelled") return order.status === "cancelled";
        return true;
      })
      .filter((order) => {
        if (!needle) return true;
        return [
          shortId(order._id),
          order.customerName,
          order.customerPhone,
          order.riderName,
          order.deliveryAddress.street,
          order.deliveryAddress.city,
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(needle));
      });
  }, [orders, filter, search]);

  /**
   * Riders eligible for a new job: approved, not already carrying something.
   * Sorted so the ones actually broadcasting a position come first — assigning
   * to a rider whose phone is off is how orders get stranded.
   */
  const assignableRiders = useMemo(
    () =>
      riders
        .filter((rider) => rider.isActive)
        .sort(
          (a, b) =>
            a.activeDeliveries - b.activeDeliveries ||
            (a.presence === "live" ? -1 : 1)
        ),
    [riders]
  );

  const handleAssign = async (orderId: Id<"orders">, riderId: Id<"users">) => {
    try {
      await assignRider({ orderId, deliveryPartnerId: riderId });
      toast.success("Rider assigned");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to assign rider"
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Assign riders, chase payments and inspect any order end to end."
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Open" value={counts.open} icon={ShoppingCart} tone="info" loading={loading} />
        <StatCard
          label="Needs a rider"
          value={counts.unassigned}
          icon={MapPin}
          tone={counts.unassigned > 0 ? "warning" : "default"}
          loading={loading}
        />
        <StatCard
          label="Unpaid & open"
          value={counts.unpaid}
          hint="A rider can only be assigned once paid"
          icon={Phone}
          tone={counts.unpaid > 0 ? "danger" : "default"}
          loading={loading}
        />
        <StatCard label="Delivered" value={counts.delivered} tone="positive" loading={loading} />
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <CardTitle>Order management</CardTitle>
              <CardDescription>
                {visible.length} of {orders.length} orders shown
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
                  placeholder="Order, customer, address"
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
              icon={ShoppingCart}
              title="Nothing here"
              description="No order matches this filter."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Rider</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visible.map((order) => (
                    <TableRow key={order._id}>
                      <TableCell>
                        <div className="font-medium">{shortId(order._id)}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(order._creationTime).toLocaleString()}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="font-medium">{order.customerName}</div>
                        <div className="text-xs text-muted-foreground">
                          {order.customerPhone}
                        </div>
                      </TableCell>

                      <TableCell className="text-sm">
                        {titleCase(order.orderKind ?? "commerce")}
                      </TableCell>

                      <TableCell>
                        <StatusPill status={order.paymentStatus ?? "pending"} />
                        <div className="mt-1 text-xs text-muted-foreground">
                          {PAYMENT_LABELS[order.paymentMethod ?? "cash"]}
                        </div>
                      </TableCell>

                      <TableCell>
                        <StatusPill status={order.status} />
                      </TableCell>

                      <TableCell>
                        {order.riderName ? (
                          <span className="text-sm">{order.riderName}</span>
                        ) : OPEN_STATUSES.includes(order.status) ? (
                          order.paymentStatus !== "paid" ? (
                            <span className="text-xs text-muted-foreground">
                              Awaiting payment
                            </span>
                          ) : (
                            <Select
                              onValueChange={(value) =>
                                handleAssign(order._id, value as Id<"users">)
                              }
                            >
                              <SelectTrigger className="w-40">
                                <SelectValue placeholder="Assign rider" />
                              </SelectTrigger>
                              <SelectContent>
                                {assignableRiders.length === 0 ? (
                                  <div className="px-2 py-1.5 text-sm text-muted-foreground">
                                    No available riders
                                  </div>
                                ) : (
                                  assignableRiders.map((rider) => (
                                    <SelectItem key={rider._id} value={rider._id}>
                                      <span className="flex items-center gap-2">
                                        <span
                                          className="inline-block h-2 w-2 rounded-full"
                                          style={{
                                            backgroundColor:
                                              rider.presence === "live"
                                                ? "#22c55e"
                                                : rider.presence === "idle"
                                                  ? "#f59e0b"
                                                  : "#64748b",
                                          }}
                                        />
                                        {rider.name} · {rider.activeDeliveries} active
                                      </span>
                                    </SelectItem>
                                  ))
                                )}
                              </SelectContent>
                            </Select>
                          )
                        ) : (
                          <span className="text-sm text-muted-foreground">—</span>
                        )}
                      </TableCell>

                      <TableCell className="text-right tabular-nums">
                        {money(order.totalAmount)}
                      </TableCell>

                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedOrder(order)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={selectedOrder !== null}
        onOpenChange={(open) => !open && setSelectedOrder(null)}
      >
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-hidden">
          <DialogHeader>
            <DialogTitle>
              {selectedOrder ? shortId(selectedOrder._id) : "Order"}
            </DialogTitle>
            <DialogDescription>
              {selectedOrder
                ? new Date(selectedOrder._creationTime).toLocaleString()
                : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedOrder && (
            <ScrollArea className="max-h-[60vh] pr-4">
              <div className="space-y-5">
                <div className="flex flex-wrap gap-2">
                  <StatusPill status={selectedOrder.status} />
                  <StatusPill status={selectedOrder.paymentStatus ?? "pending"} />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="text-muted-foreground">Customer</Label>
                    <p className="text-sm">{selectedOrder.customerName}</p>
                    <p className="text-sm text-muted-foreground">
                      {selectedOrder.customerPhone}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Rider</Label>
                    <p className="text-sm">
                      {selectedOrder.riderName ?? "Unassigned"}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Payment</Label>
                    <p className="text-sm">
                      {PAYMENT_LABELS[selectedOrder.paymentMethod ?? "cash"]}
                    </p>
                    {selectedOrder.paymentReference && (
                      <p className="text-xs text-muted-foreground break-all">
                        {selectedOrder.paymentReference}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Order type</Label>
                    <p className="text-sm">
                      {titleCase(selectedOrder.orderKind ?? "commerce")}
                    </p>
                    {selectedOrder.distanceKm != null && (
                      <p className="text-xs text-muted-foreground">
                        {selectedOrder.distanceKm} km
                      </p>
                    )}
                  </div>
                </div>

                <Separator />

                {selectedOrder.pickupAddress && (
                  <div>
                    <Label className="text-muted-foreground">Pickup</Label>
                    <p className="text-sm text-pretty">
                      {[
                        selectedOrder.pickupAddress.street,
                        selectedOrder.pickupAddress.city,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                )}

                <div>
                  <Label className="text-muted-foreground">Delivery address</Label>
                  <p className="text-sm text-pretty">
                    {formatAddress(selectedOrder.deliveryAddress)}
                  </p>
                </div>

                {selectedOrder.notes && (
                  <div>
                    <Label className="text-muted-foreground">Notes</Label>
                    <p className="text-sm text-pretty text-muted-foreground">
                      {selectedOrder.notes}
                    </p>
                  </div>
                )}

                {selectedOrder.items.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-muted-foreground">Items</Label>
                    {selectedOrder.items.map((item, index) => (
                      <div
                        key={index}
                        className="flex justify-between text-sm"
                      >
                        <span>
                          {item.quantity}× {item.name}
                        </span>
                        <span className="tabular-nums">
                          {money(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <Separator />

                <div className="space-y-1.5 text-sm">
                  {selectedOrder.subtotal != null && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal</span>
                      <span className="tabular-nums">
                        {money(selectedOrder.subtotal)}
                      </span>
                    </div>
                  )}
                  {selectedOrder.deliveryFee != null && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Delivery fee</span>
                      <span className="tabular-nums">
                        {money(selectedOrder.deliveryFee)}
                      </span>
                    </div>
                  )}
                  {selectedOrder.riderEarning != null && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Rider earning</span>
                      <span className="tabular-nums">
                        {money(selectedOrder.riderEarning)}
                      </span>
                    </div>
                  )}
                  {selectedOrder.platformRevenue != null && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Platform revenue</span>
                      <span className="tabular-nums">
                        {money(selectedOrder.platformRevenue)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t pt-2 font-medium">
                    <span>Total</span>
                    <span className="tabular-nums">
                      {money(selectedOrder.totalAmount)}
                    </span>
                  </div>
                </div>
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
