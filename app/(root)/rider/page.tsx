"use client"

import { useEffect, useMemo, useState } from "react"
import { useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Clock, MapPin, Phone, Package, CheckCircle, X, ArrowLeft, Truck, User, Navigation, QrCode, Wallet } from "lucide-react"
import Link from "next/link"
import { RiderLocationReporter } from "@/components/rider-location-reporter"

const PAYMENT_LABELS: Record<string, string> = {
  mobile_money: "Mobile Money",
}

function minutesUntil(ts: number) {
  return Math.max(0, Math.round((ts - Date.now()) / 60000))
}

function shortId(id: string) {
  return id.slice(-6).toUpperCase()
}

export default function RiderDashboard() {
  const [isAvailable, setIsAvailable] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [ratePerKm, setRatePerKm] = useState("350")
  const [rateMessage, setRateMessage] = useState("")
  const [declined, setDeclined] = useState<Set<string>>(new Set())
  const [deliveryPins, setDeliveryPins] = useState<Record<string, string>>({})
  const [confirmationError, setConfirmationError] = useState<Record<string, string>>({})

  const board = useQuery(api.orders.getRiderBoard, { now })
  const courierProfile = useQuery(api.couriers.myProfile)
  const earnings = useQuery(api.deliveryProofs.getMyEarnings)
  const acceptOrder = useMutation(api.orders.acceptDelivery)
  const updateOrderStatus = useMutation(api.orders.updateOrderStatus)
  const confirmDelivery = useMutation(api.deliveryProofs.confirmDelivery)
  const setCourierAvailability = useMutation(api.couriers.setAvailability)
  const setRatePerKmMutation = useMutation(api.couriers.setRatePerKm)

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (courierProfile) {
      setIsAvailable(courierProfile.available)
      setRatePerKm(String(courierProfile.ratePerKmRwf ?? 350))
    }
  }, [courierProfile])

  const saveRate = async () => {
    setRateMessage("")
    try {
      const saved = await setRatePerKmMutation({ ratePerKmRwf: Number(ratePerKm) })
      setRatePerKm(String(saved))
      setRateMessage("Rate saved")
    } catch (cause) {
      setRateMessage(cause instanceof Error ? cause.message : "Could not save rate")
    }
  }

  const changeAvailability = async (available: boolean) => {
    setIsAvailable(available)
    try { await setCourierAvailability({ available }) } catch { setIsAvailable(!available) }
  }

  const rider = board?.rider ?? null
  const available = useMemo(
    () => (board?.available ?? []).filter((o) => !declined.has(o._id)),
    [board, declined]
  )
  const active = board?.active ?? []
  const completed = board?.completed ?? []

  const todaysEarnings = earnings?.available ?? 0

  // Orders whose customers are watching this rider move.
  const activeOrderIds = useMemo(() => active.map((o) => o._id), [active])

  const acceptDelivery = async (orderId: Id<"orders">) => {
    await acceptOrder({ orderId })
  }

  const rejectDelivery = (orderId: string) => {
    setDeclined((prev) => new Set(prev).add(orderId))
  }

  const advanceDelivery = async (orderId: Id<"orders">, status: "picked_up" | "out_for_delivery") => {
    await updateOrderStatus({ orderId, status })
  }

  const confirmWithPin = async (orderId: Id<"orders">) => {
    setConfirmationError((current) => ({ ...current, [orderId]: "" }))
    try {
      await confirmDelivery({ orderId, pin: deliveryPins[orderId]?.trim() })
    } catch (error) {
      setConfirmationError((current) => ({
        ...current,
        [orderId]: error instanceof Error ? error.message : "Could not confirm delivery",
      }))
    }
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
                <Switch id="availability" checked={isAvailable} onCheckedChange={changeAvailability} />
                <Label htmlFor="availability" className="text-sm">
                  {isAvailable ? "Available" : "Offline"}
                </Label>
              </div>
              <Badge variant={isAvailable ? "default" : "secondary"}>{isAvailable ? "Online" : "Offline"}</Badge>
            </div>
          </div>
          {/* Streams this rider's position to the customers watching them. */}
          <div className="flex justify-end mt-2">
            <RiderLocationReporter activeOrderIds={activeOrderIds} enabled={isAvailable} />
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

                <div className="space-y-2">
                  <Label htmlFor="rate-per-km" className="flex items-center gap-2 text-sm font-semibold">
                    <Wallet className="h-4 w-4 text-primary" /> Your price per kilometre
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="rate-per-km"
                      type="number"
                      inputMode="numeric"
                      min={200}
                      max={1500}
                      step={50}
                      value={ratePerKm}
                      onChange={(event) => setRatePerKm(event.target.value)}
                      aria-describedby="rate-help"
                    />
                    <Button type="button" variant="outline" onClick={saveRate}>Save</Button>
                  </div>
                  <p id="rate-help" className="text-xs text-muted-foreground">200–1,500 RWF/km. Customers see the final calculated price.</p>
                  {rateMessage && <p className={`text-xs ${rateMessage === "Rate saved" ? "text-emerald-500" : "text-destructive"}`}>{rateMessage}</p>}
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Today&apos;s Deliveries</span>
                    <span className="font-medium">{completed.length}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-muted-foreground">Delivered Value</span>
                    <span className="font-medium text-primary">{todaysEarnings.toLocaleString()} RWF</span>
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
                          <CardTitle className="text-lg">Delivery #{shortId(request._id)}</CardTitle>
                          <Badge variant="outline">
                            Customer paid · {PAYMENT_LABELS[request.paymentMethod ?? "mobile_money"]}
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
                          {request.pickupAddress && <div className="flex items-start gap-2">
                            <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                            <span className="text-sm text-pretty"><strong>Pickup:</strong> {request.pickupAddress.street}</span>
                          </div>}
                          <div className="flex items-start gap-2"><Navigation className="h-4 w-4 text-muted-foreground mt-0.5" /><span className="text-sm text-pretty"><strong>Drop-off:</strong> {request.deliveryAddress.street}</span></div>
                        </div>

                        <Separator />

                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-sm font-medium">
                            <Package className="h-4 w-4" />
                            {request.orderKind === "product_delivery" || request.orderKind === "commerce" ? `Items (${request.items.length})` : "Package"}
                          </div>
                          <div className="space-y-1">
                            {request.orderKind !== "product_delivery" && request.orderKind !== "commerce" && <div className="text-sm"><span className="font-medium">{request.packageDescription}</span><span className="ml-2 text-muted-foreground">· {request.packageSize}</span></div>}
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
                            <span>You earn</span>
                            <span className="text-primary">{(request.riderEarning ?? request.riderQuotedAmount ?? Math.floor((request.deliveryFee ?? request.totalAmount) * 0.8)).toLocaleString()} RWF</span>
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
                          <CardTitle className="text-lg">Delivery #{shortId(delivery._id)}</CardTitle>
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
                              <span className="text-sm text-pretty">{delivery.pickupAddress ? `${delivery.pickupAddress.street} → ` : ""}{delivery.deliveryAddress.street}</span>
                            </div>
                          </div>
                          <div className="space-y-2">
                            <div className="flex justify-between">
                              <span className="text-sm text-muted-foreground">Your earning</span>
                              <span className="font-medium">{(delivery.riderEarning ?? delivery.riderQuotedAmount ?? Math.floor((delivery.deliveryFee ?? delivery.totalAmount) * 0.8)).toLocaleString()} RWF</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-sm text-muted-foreground">Payment</span>
                              <span className="text-sm">
                                Customer paid in app
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-sm text-muted-foreground">ETA</span>
                              <span className="text-sm">{minutesUntil(delivery.estimatedDeliveryTime)} min</span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-3">
                          {delivery.status === "ready_for_pickup" && (
                            <Button onClick={() => advanceDelivery(delivery._id, "picked_up")} className="w-full">
                              <Package className="h-4 w-4 mr-2" /> Confirm package pickup
                            </Button>
                          )}
                          {delivery.status === "picked_up" && (
                            <Button onClick={() => advanceDelivery(delivery._id, "out_for_delivery")} className="w-full">
                              <Navigation className="h-4 w-4 mr-2" /> Start route to recipient
                            </Button>
                          )}
                          {delivery.status === "out_for_delivery" && (
                            <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-3">
                              <div className="flex items-center gap-2 font-medium"><QrCode className="h-4 w-4" /> Scan customer QR to finish</div>
                              <p className="text-sm text-muted-foreground">Use your phone camera on the customer&apos;s QR. If scanning is unavailable, enter their six-digit PIN.</p>
                              <div className="flex gap-2">
                                <Input
                                  inputMode="numeric"
                                  maxLength={6}
                                  placeholder="6-digit PIN"
                                  value={deliveryPins[delivery._id] ?? ""}
                                  onChange={(event) => setDeliveryPins((current) => ({ ...current, [delivery._id]: event.target.value.replace(/\D/g, "") }))}
                                />
                                <Button onClick={() => confirmWithPin(delivery._id)} disabled={(deliveryPins[delivery._id]?.length ?? 0) !== 6}>Confirm</Button>
                              </div>
                              {confirmationError[delivery._id] && <p className="text-sm text-destructive">{confirmationError[delivery._id]}</p>}
                            </div>
                          )}
                          <div className="flex gap-2">
                          {delivery.contactPhone && (
                            <a href={`tel:${delivery.contactPhone}`}>
                              <Button variant="outline">
                                <Phone className="h-4 w-4 mr-2" />
                                Call Customer
                              </Button>
                            </a>
                          )}
                          </div>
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
                              <div className="font-medium">Delivery #{shortId(delivery._id)}</div>
                              <div className="text-sm text-muted-foreground">{delivery.contactName ?? "Customer"}</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-medium text-primary">{(delivery.riderEarning ?? 0).toLocaleString()} RWF earned</div>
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
