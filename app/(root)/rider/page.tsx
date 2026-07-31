"use client"

import { useMemo, useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Clock, MapPin, Phone, Package, CheckCircle, X, ArrowLeft, Truck, User, Navigation } from "lucide-react"
import Link from "next/link"
import { RiderLocationReporter } from "@/components/rider-location-reporter"

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash on Delivery",
  mobile_money: "Mobile Money",
}

function minutesUntil(ts: number) {
  return Math.max(0, Math.round((ts - Date.now()) / 60000))
}

function shortId(id: string) {
  return id.slice(-6).toUpperCase()
}

export default function RiderDashboard() {
  const [isAvailable, setIsAvailable] = useState(true)
  const [declined, setDeclined] = useState<Set<string>>(new Set())

  const board = useQuery(api.orders.getRiderBoard)
  const updateOrderStatus = useMutation(api.orders.updateOrderStatus)

  const rider = board?.rider ?? null
  const available = useMemo(
    () => (board?.available ?? []).filter((o) => !declined.has(o._id)),
    [board, declined]
  )
  const active = board?.active ?? []
  const completed = board?.completed ?? []

  const todaysEarnings = completed.reduce((sum, o) => sum + o.totalAmount, 0)

  // Orders whose customers are watching this rider move.
  const activeOrderIds = useMemo(() => active.map((o) => o._id), [active])

  const acceptDelivery = async (orderId: Id<"orders">) => {
    if (!rider) return
    await updateOrderStatus({
      orderId,
      status: "out_for_delivery",
      deliveryPartnerId: rider.id,
    })
  }

  const rejectDelivery = (orderId: string) => {
    setDeclined((prev) => new Set(prev).add(orderId))
  }

  const markAsDelivered = async (orderId: Id<"orders">) => {
    await updateOrderStatus({ orderId, status: "delivered" })
  }

  const isLoading = board === undefined
  const notSignedIn = board !== undefined && rider === null

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="border-b border-border/40 bg-card/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="h-4 w-4 mr-2" />
                  Back
                </Button>
              </Link>
              <div className="flex items-center gap-2">
                <Truck className="h-6 w-6 text-primary" />
                <h1 className="text-xl font-bold">Rider Dashboard</h1>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center space-x-2">
                <Switch id="availability" checked={isAvailable} onCheckedChange={setIsAvailable} />
                <Label htmlFor="availability" className="text-sm">
                  {isAvailable ? "Available" : "Offline"}
                </Label>
              </div>
              <Badge variant={isAvailable ? "default" : "secondary"}>{isAvailable ? "Online" : "Offline"}</Badge>
            </div>
          </div>
          {/* Streams this rider's position to the customers watching them. */}
          <div className="flex justify-end mt-2">
            <RiderLocationReporter activeOrderIds={activeOrderIds} />
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        {notSignedIn && (
          <Card className="border-border/40 bg-card/50 backdrop-blur-sm mb-8">
            <CardContent className="pt-6 text-center text-muted-foreground">
              <User className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>Please sign in as a delivery partner to see delivery requests.</p>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Sidebar - Rider Stats */}
          <div className="lg:col-span-1">
            <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Rider Profile
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="text-center">
                  <div className="w-16 h-16 bg-primary/20 rounded-full flex items-center justify-center mx-auto mb-3">
                    <User className="h-8 w-8 text-primary" />
                  </div>
                  <h3 className="font-medium">{rider?.name ?? "Rider"}</h3>
                  <div className="flex items-center justify-center gap-1 text-sm text-muted-foreground">
                    <span>{completed.length} delivered</span>
                  </div>
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Today&apos;s Deliveries</span>
                    <span className="font-medium">{completed.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Delivered Value</span>
                    <span className="font-medium text-primary">{todaysEarnings.toLocaleString()} Rwf</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Active Jobs</span>
                    <span className="font-medium">{active.length}</span>
                  </div>
                </div>

                <Button className="w-full bg-transparent" variant="outline">
                  <Navigation className="h-4 w-4 mr-2" />
                  View Map
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Main Content */}
          <div className="lg:col-span-3 space-y-8">
            {/* New Delivery Requests */}
            <section>
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">New Delivery Requests</h2>
                <Badge variant="outline">{available.length} pending</Badge>
              </div>

              {!isAvailable && (
                <Card className="border-border/40 bg-card/50 backdrop-blur-sm mb-6">
                  <CardContent className="pt-6">
                    <div className="text-center text-muted-foreground">
                      <Truck className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>You&apos;re currently offline. Turn on availability to receive delivery requests.</p>
                    </div>
                  </CardContent>
                </Card>
              )}

              {isAvailable && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {available.map((request) => (
                    <Card key={request._id} className="border-border/40 bg-card/50 backdrop-blur-sm">
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-lg">Order #{shortId(request._id)}</CardTitle>
                          <Badge variant="outline">
                            {PAYMENT_LABELS[request.paymentMethod ?? "cash"] ?? "Cash on Delivery"}
                          </Badge>
                        </div>
                        <CardDescription>
                          <div className="flex items-center gap-4 text-sm">
                            <span className="flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {minutesUntil(request.estimatedDeliveryTime)} min
                            </span>
                          </div>
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium">{request.contactName ?? "Customer"}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-muted-foreground" />
                            <span className="text-sm">{request.contactPhone ?? "—"}</span>
                          </div>
                          <div className="flex items-start gap-2">
                            <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                            <span className="text-sm text-pretty">{request.deliveryAddress.street}</span>
                          </div>
                        </div>

                        <Separator />

                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-sm font-medium">
                            <Package className="h-4 w-4" />
                            Items ({request.items.length})
                          </div>
                          <div className="space-y-1">
                            {request.items.map((item, index) => (
                              <div key={index} className="flex justify-between text-sm">
                                <span>
                                  {item.quantity}x {item.name}
                                </span>
                                <span>{(item.price * item.quantity).toLocaleString()} Rwf</span>
                              </div>
                            ))}
                          </div>
                          <div className="flex justify-between font-medium pt-2 border-t">
                            <span>Total</span>
                            <span className="text-primary">{request.totalAmount.toLocaleString()} Rwf</span>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <Button
                            onClick={() => acceptDelivery(request._id)}
                            className="flex-1"
                            disabled={!isAvailable || !rider}
                          >
                            <CheckCircle className="h-4 w-4 mr-2" />
                            Accept
                          </Button>
                          <Button onClick={() => rejectDelivery(request._id)} variant="outline" className="flex-1">
                            <X className="h-4 w-4 mr-2" />
                            Decline
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {isAvailable && available.length === 0 && !isLoading && (
                <Card className="border-border/40 bg-card/50 backdrop-blur-sm">
                  <CardContent className="pt-6">
                    <div className="text-center text-muted-foreground">
                      <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>No new delivery requests at the moment.</p>
                      <p className="text-sm">New orders will appear here when available.</p>
                    </div>
                  </CardContent>
                </Card>
              )}
            </section>

            {/* Active Deliveries */}
            {active.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Active Deliveries</h2>
                  <Badge variant="default">{active.length} in progress</Badge>
                </div>

                <div className="grid grid-cols-1 gap-6">
                  {active.map((delivery) => (
                    <Card key={delivery._id} className="border-border/40 bg-card/50 backdrop-blur-sm">
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-lg">Order #{shortId(delivery._id)}</CardTitle>
                          <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20">In Progress</Badge>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <span className="font-medium">{delivery.contactName ?? "Customer"}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Phone className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm">{delivery.contactPhone ?? "—"}</span>
                            </div>
                            <div className="flex items-start gap-2">
                              <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                              <span className="text-sm text-pretty">{delivery.deliveryAddress.street}</span>
                            </div>
                          </div>
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-sm text-muted-foreground">Total Amount</span>
                              <span className="font-medium">{delivery.totalAmount.toLocaleString()} Rwf</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-sm text-muted-foreground">Payment</span>
                              <span className="text-sm">
                                {PAYMENT_LABELS[delivery.paymentMethod ?? "cash"] ?? "Cash on Delivery"}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-sm text-muted-foreground">ETA</span>
                              <span className="text-sm">{minutesUntil(delivery.estimatedDeliveryTime)} min</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <Button onClick={() => markAsDelivered(delivery._id)} className="flex-1">
                            <CheckCircle className="h-4 w-4 mr-2" />
                            Mark as Delivered
                          </Button>
                          {delivery.contactPhone && (
                            <a href={`tel:${delivery.contactPhone}`}>
                              <Button variant="outline">
                                <Phone className="h-4 w-4 mr-2" />
                                Call Customer
                              </Button>
                            </a>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {/* Completed Deliveries */}
            {completed.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-bold">Completed Today</h2>
                  <Badge variant="outline">{completed.length} completed</Badge>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {completed.map((delivery) => (
                    <Card key={delivery._id} className="border-border/40 bg-card/50 backdrop-blur-sm">
                      <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 bg-green-500/20 rounded-full flex items-center justify-center">
                              <CheckCircle className="h-5 w-5 text-green-500" />
                            </div>
                            <div>
                              <div className="font-medium">Order #{shortId(delivery._id)}</div>
                              <div className="text-sm text-muted-foreground">{delivery.contactName ?? "Customer"}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-medium text-primary">{delivery.totalAmount.toLocaleString()} Rwf</div>
                            <div className="text-sm text-muted-foreground">Delivered</div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
