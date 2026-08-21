"use client";

import { Suspense, useState } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useMutation, useQuery } from "convex/react";
import { QRCodeSVG } from "qrcode.react";
import { api } from "@/convex/_generated/api";
import { useSearchParams } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  CheckCircle,
  Clock,
  Truck,
  MapPin,
  Package,
  Phone,
  Home,
  QrCode,
} from "lucide-react";
import Link from "next/link";
import { Id } from "@/convex/_generated/dataModel";
import { DELIVERY_FEE } from "@/constant";

// Leaflet reaches for `window` on import, so the map can't be server-rendered.
const DeliveryMap = dynamic(
  () => import("@/components/delivery-map").then((m) => m.DeliveryMap),
  {
    ssr: false,
    loading: () => (
      <div className="h-72 w-full rounded-lg bg-muted/50 flex items-center justify-center text-sm text-muted-foreground">
        Loading map…
      </div>
    ),
  }
);

/** Real order statuses, in the order they happen. */
const STATUS_INFO: Record<
  string,
  { icon: React.ReactNode; title: string; description: string; color: string }
> = {
  pending: {
    icon: <Clock className="h-6 w-6 text-yellow-500" />,
    title: "Awaiting Payment",
    description: "We're waiting for your payment to clear",
    color: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
  },
  confirmed: {
    icon: <CheckCircle className="h-6 w-6 text-sky-500" />,
    title: "Delivery Requested",
    description: "Your payment cleared and riders can now accept the delivery",
    color: "bg-sky-500/10 text-sky-500 border-sky-500/20",
  },
  preparing: {
    icon: <Clock className="h-6 w-6 text-sky-500" />,
    title: "Finding Your Rider",
    description: "An available rider is being matched to the route",
    color: "bg-sky-500/10 text-sky-500 border-sky-500/20",
  },
  ready_for_pickup: {
    icon: <Package className="h-6 w-6 text-blue-500" />,
    title: "Rider Assigned",
    description: "Your rider is heading to the pickup point",
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  },
  picked_up: {
    icon: <Truck className="h-6 w-6 text-blue-500" />,
    title: "Picked Up",
    description: "The rider collected your delivery",
    color: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  },
  out_for_delivery: {
    icon: <Truck className="h-6 w-6 text-indigo-500" />,
    title: "Out for Delivery",
    description: "Your rider is on the way",
    color: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
  },
  delivered: {
    icon: <CheckCircle className="h-6 w-6 text-green-500" />,
    title: "Delivered",
    description: "Your order has been delivered successfully",
    color: "bg-green-500/10 text-green-500 border-green-500/20",
  },
  cancelled: {
    icon: <Clock className="h-6 w-6 text-red-500" />,
    title: "Cancelled",
    description: "This order was cancelled",
    color: "bg-red-500/10 text-red-500 border-red-500/20",
  },
};

/** Statuses at which the rider is carrying the order and worth mapping. */
const EN_ROUTE = new Set(["picked_up", "out_for_delivery"]);

/** Pipeline order, used to decide which progress steps are already behind us. */
const STATUS_ORDER = [
  "pending",
  "confirmed",
  "preparing",
  "ready_for_pickup",
  "picked_up",
  "out_for_delivery",
  "delivered",
];

const PROGRESS_STEPS = [
  {
    atStatus: "confirmed",
    icon: <CheckCircle className="h-4 w-4" />,
    title: "Payment Confirmed",
    description: "Your delivery became visible to riders",
  },
  {
    atStatus: "ready_for_pickup",
    icon: <Package className="h-4 w-4" />,
    title: "Rider Assigned",
    description: "A rider accepted your route",
  },
  {
    atStatus: "out_for_delivery",
    icon: <Truck className="h-4 w-4" />,
    title: "Out for Delivery",
    description: "Rider is on the way",
  },
  {
    atStatus: "delivered",
    icon: <Home className="h-4 w-4" />,
    title: "Delivered",
    description: "Order delivered to your address",
  },
];

function OrderConfirmation() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") as Id<"orders">;

  // Both are reactive Convex subscriptions: status changes made by the rider or
  // admin, and every location ping, arrive here without polling.
  const orderData = useQuery(api.orders.getOrderById, { orderId });
  const tracking = useQuery(api.tracking.getRiderLocation, { orderId });
  const savedProof = useQuery(api.deliveryProofs.getDeliveryProof, { orderId });
  const createDeliveryProof = useMutation(api.deliveryProofs.createDeliveryProof);
  const [proof, setProof] = useState<null | { proofId: Id<"delivery_proofs">; pin: string; expiresAt: number }>(null);
  const [proofError, setProofError] = useState("");

  const orderStatus = orderData?.status ?? "pending";

  const minutesRemaining = orderData
    ? Math.max(
        0,
        Math.round((orderData.estimatedDeliveryTime - Date.now()) / 60000)
      )
    : 0;

  const statusInfo = STATUS_INFO[orderStatus] ?? STATUS_INFO.pending;
  const showMap = EN_ROUTE.has(orderStatus);
  const activeProof = proof ?? savedProof;

  const showDeliveryCode = async () => {
    setProofError("");
    try {
      setProof(await createDeliveryProof({ orderId }));
    } catch (error) {
      setProofError(error instanceof Error ? error.message : "Could not create delivery confirmation");
    }
  };

  if (!orderData) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Loading order details...</p>
      </div>
    );
  }

  const order = orderData;

  return (
    <div className="min-h-screen">
      {/* Header */}
      {/* <header className="border-b border-border/40 bg-card/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-6 w-6 text-primary" />
              <h1 className="text-xl font-bold">Order Tracking</h1>
            </div>
            <Link href="/customer">
              <Button variant="outline">Continue Shopping</Button>
            </Link>
          </div>
        </div>
      </header> */}

      <div className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto space-y-6">
          {/* Order Status */}
          <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
            <CardHeader className="text-center">
              <div className="flex justify-center mb-4">{statusInfo.icon}</div>
              <CardTitle className="text-2xl">{statusInfo.title}</CardTitle>
              <CardDescription>{statusInfo.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <div
                className={`p-4 rounded-lg border ${statusInfo.color} text-center`}
              >
                <div className="font-medium">
                  Order #{order._id.slice(-6).toUpperCase()}
                </div>
                {orderStatus !== "delivered" && orderStatus !== "cancelled" && (
                  <div className="text-sm mt-1">
                    {minutesRemaining > 0
                      ? `Estimated delivery: ${minutesRemaining} minutes`
                      : "Arriving any moment"}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Live rider tracking — only while someone is actually carrying it. */}
          {showMap && (
            <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Truck className="h-5 w-5" />
                  Track Your Rider
                </CardTitle>
                <CardDescription>
                  {tracking?.location
                    ? `${tracking.riderName ?? "Your rider"} is on the way`
                    : "Waiting for your rider to share their location…"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <DeliveryMap
                  rider={tracking?.location ?? null}
                  destination={tracking?.destination ?? null}
                  riderName={tracking?.riderName}
                />
                {tracking?.riderPhone && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <a
                      href={`tel:${tracking.riderPhone}`}
                      className="text-sm text-primary hover:underline"
                    >
                      Call {tracking.riderName ?? "your rider"}
                    </a>
                  </div>
                )}
                {tracking?.updatedAt && (
                  <p className="text-xs text-muted-foreground">
                    Location updated{" "}
                    {new Date(tracking.updatedAt).toLocaleTimeString()}
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {orderStatus === "out_for_delivery" && (
            <Card className="border-primary/30 bg-primary/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><QrCode className="h-5 w-5" /> Confirm handover securely</CardTitle>
                <CardDescription>Only show this code after the rider gives you the complete order. The rider cannot receive earnings without it.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!activeProof ? (
                  <Button onClick={showDeliveryCode} className="w-full">Show delivery QR code</Button>
                ) : (
                  <div className="rounded-2xl bg-white p-6 text-center text-black">
                    <QRCodeSVG
                      value={`${typeof window === "undefined" ? "" : window.location.origin}/rider/confirm?orderId=${orderId}&proofId=${activeProof.proofId}`}
                      size={220}
                      className="mx-auto"
                      level="M"
                    />
                    <p className="mt-4 text-sm text-neutral-600">Rider scans this with their phone</p>
                    <p className="mt-3 text-3xl font-black tracking-[0.35em]">{activeProof.pin}</p>
                    <p className="mt-1 text-xs text-neutral-500">PIN fallback · expires in five minutes</p>
                    <Button variant="outline" onClick={showDeliveryCode} className="mt-4">Refresh code</Button>
                  </div>
                )}
                {proofError && <p className="text-sm text-destructive">{proofError}</p>}
              </CardContent>
            </Card>
          )}

          {/* Delivery Progress */}
          <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>Delivery Progress</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {PROGRESS_STEPS.map((step) => {
                  const reached =
                    STATUS_ORDER.indexOf(orderStatus) >=
                    STATUS_ORDER.indexOf(step.atStatus);
                  return (
                    <div key={step.atStatus} className="flex items-center gap-4">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center ${
                          reached
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {step.icon}
                      </div>
                      <div className="flex-1">
                        <div className="font-medium">{step.title}</div>
                        <div className="text-sm text-muted-foreground">
                          {step.description}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Delivery Details */}
          <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
            <CardHeader>
              <CardTitle>{order.orderKind === "product_delivery" || order.orderKind === "commerce" ? "Product Order" : "Delivery Details"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {order.orderKind !== "product_delivery" && order.orderKind !== "commerce" ? (
                <div className="space-y-4">
                  <div><p className="text-sm text-muted-foreground">Item</p><p className="font-medium">{order.packageDescription}</p></div>
                  {order.pickupAddress && <div className="flex items-start gap-3"><Package className="mt-1 h-4 w-4 text-primary" /><div><p className="font-medium">Pickup</p><p className="text-sm text-muted-foreground">{order.pickupAddress.street}, {order.pickupAddress.city}</p></div></div>}
                  <div className="flex items-start gap-3"><MapPin className="mt-1 h-4 w-4 text-primary" /><div><p className="font-medium">Destination</p><p className="text-sm text-muted-foreground">{order.deliveryAddress.street}, {order.deliveryAddress.city}</p></div></div>
                  {order.finderCommission && <div className="flex items-center justify-between border-t pt-4"><span>Finder reward</span><span>{order.finderCommission.toLocaleString()} RWF</span></div>}
                  <div className="flex items-center justify-between border-t pt-4"><span>Total paid</span><span className="text-lg font-bold text-primary">{order.totalAmount.toLocaleString()} RWF</span></div>
                </div>
              ) : <><div className="space-y-3">
                {order.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between"
                  >
                    <div className="flex-1">
                      <div className="font-medium">{item.name}</div>
                      <div className="text-sm text-muted-foreground">
                        Qty: {item.quantity}
                      </div>
                    </div>
                    <div className="font-medium">
                      {(item.price * item.quantity).toLocaleString()} rwf
                    </div>
                  </div>
                ))}
              </div>

              <Separator />

              <div className="space-y-2">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>
                  
                    {order.items
                      .reduce(
                        (acc, item) => acc + item.price * item.quantity,
                        0
                      )
                      .toLocaleString()} Rwf
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Delivery Fee</span>
                  <span>{DELIVERY_FEE.toLocaleString()} Rwf</span>
                </div>
                <Separator />
                <div className="flex justify-between text-lg font-bold">
                  <span>Total</span>
                  <span className="text-primary">
                    {order.totalAmount.toLocaleString()} Rwf
                  </span>
                </div>
              </div></>}

              <Separator />

              <div className="space-y-3">
                {(order.orderKind === "product_delivery" || order.orderKind === "commerce") && <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-muted-foreground mt-1" />
                  <div>
                    <div className="font-medium">Delivery Address</div>
                    <div className="text-sm text-muted-foreground">
                      {order.deliveryAddress.street},{" "}
                      {order.deliveryAddress.city},{" "}
                      {order.deliveryAddress.zipCode}
                    </div>
                  </div>
                </div>}
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="font-medium">Contact Number</div>
                    <div className="text-sm text-muted-foreground">
                      {order.contactPhone ?? "Not provided"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="outline">{order.status}</Badge>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Actions */}
          <div className="flex gap-4">
            <Link href="/customer" className="flex-1">
              <Button variant="outline" className="w-full bg-transparent">
                New Delivery
              </Button>
            </Link>
            <Button variant="outline" className="flex-1 bg-transparent">
              Contact Support
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// useSearchParams opts the route into client-side rendering; without a Suspense
// boundary Next fails the production build when it tries to prerender.
export default function OrderConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <p>Loading order details...</p>
        </div>
      }
    >
      <OrderConfirmation />
    </Suspense>
  );
}
