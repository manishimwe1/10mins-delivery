"use client";

import { PaymentModal } from "@/components/payment-modal";
import { RouteMap, type RoutePin } from "@/components/route-map";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { quoteRoute, SIZE_CHARGE_RWF, type PackageSize, type Point } from "@/lib/delivery-pricing";
import { useRoadRoute } from "@/lib/use-road-route";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Check,
  FileText,
  Loader2,
  Lock,
  Package,
  Route,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Utensils,
  Wine,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";

const categories = [
  { value: "documents", label: "Documents", icon: FileText },
  { value: "food", label: "Food", icon: Utensils },
  { value: "parcel", label: "Parcel", icon: Package },
  { value: "fragile", label: "Fragile", icon: Wine },
  { value: "other", label: "Other", icon: Sparkles },
] as const;

const sizes = [
  { value: "small", label: "Small", hint: "Backpack" },
  { value: "medium", label: "Medium", hint: "Moto box" },
  { value: "large", label: "Large", hint: "Car boot" },
] as const;

const money = (value: number) => `${value.toLocaleString()} RWF`;

function CustomerDeliveryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const productId = searchParams.get("productId") as Id<"products"> | null;
  const foundDocumentId = searchParams.get("foundDocumentId") as Id<"found_documents"> | null;
  const productList = useQuery(api.products.getProducts);
  const documentList = useQuery(api.foundDocuments.listPublished);
  const selectedProduct = productList?.find((product) => product._id === productId);
  const selectedDocument = documentList?.find((document) => document._id === foundDocumentId);
  const hasManagedPickup = Boolean(productId || foundDocumentId);
  const sourceLabel =
    selectedProduct?.name ??
    (selectedDocument ? `${selectedDocument.documentType.replaceAll("_", " ")} for ${selectedDocument.holderNameMasked}` : null);
  const createDeliveryRequest = useMutation(api.orders.createDeliveryRequest);

  const [step, setStep] = useState<1 | 2>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [presenceNow, setPresenceNow] = useState(() => Date.now());
  const [selectedRiderId, setSelectedRiderId] = useState<Id<"users"> | null>(null);
  const [activePin, setActivePin] = useState<RoutePin>(hasManagedPickup ? "destination" : "pickup");
  const [order, setOrder] = useState<{ id: Id<"orders">; amount: number } | null>(null);
  const [guestAccessToken, setGuestAccessToken] = useState("");
  const [form, setForm] = useState({
    packageCategory: "parcel" as (typeof categories)[number]["value"],
    packageSize: "small" as PackageSize,
    packageDescription: "",
    pickupStreet: "",
    pickupCity: "Kigali",
    destinationStreet: "",
    destinationCity: "Kigali",
    senderName: "",
    senderPhone: "",
    recipientName: "",
    recipientPhone: "",
    notes: "",
  });
  const [pickupPoint, setPickupPoint] = useState<Point | null>(null);
  const [destinationPoint, setDestinationPoint] = useState<Point | null>(null);
  const riderSummary = useQuery(api.orders.getAvailableRiderSummary, { now: presenceNow });

  useEffect(() => {
    const interval = window.setInterval(() => setPresenceNow(Date.now()), 15_000);
    return () => window.clearInterval(interval);
  }, []);

  const nearbyRiders = useQuery(
    api.couriers.getNearby,
    pickupPoint
      ? { pickup: pickupPoint, destination: destinationPoint ?? undefined, packageSize: form.packageSize, now: presenceNow }
      : "skip",
  );
  const selectedRider = nearbyRiders?.find((rider) => rider.userId === selectedRiderId) ?? null;
  const mapRiders = useMemo(() => nearbyRiders ?? [], [nearbyRiders]);

  useEffect(() => {
    if (selectedRiderId && nearbyRiders && !nearbyRiders.some((rider) => rider.userId === selectedRiderId)) {
      setSelectedRiderId(null);
    }
  }, [nearbyRiders, selectedRiderId]);

  const update = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));

  const setPin = (pin: RoutePin, point: Point) => {
    setError("");
    if (pin === "pickup") setPickupPoint(point);
    else setDestinationPoint(point);
    if (pin === "pickup" && !destinationPoint) setActivePin("destination");
  };

  const captureLocation = (pin: RoutePin) => {
    setError("");
    if (!navigator.geolocation) return setError("Location is not supported on this device.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPin(pin, { lat: coords.latitude, lng: coords.longitude });
        setLocating(false);
      },
      () => {
        setError("Location access failed. Enable location permission and try again.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  // Real road distance, debounced so dragging a pin doesn't bill a request per frame.
  const { route: roadRoute, path: roadPath, loading: routeLoading } = useRoadRoute(pickupPoint, destinationPoint);

  const quote = useMemo(
    () => (hasManagedPickup ? null : quoteRoute(pickupPoint, destinationPoint, form.packageSize, roadRoute)),
    [hasManagedPickup, pickupPoint, destinationPoint, form.packageSize, roadRoute],
  );

  const pinsReady = hasManagedPickup ? Boolean(destinationPoint) : Boolean(pickupPoint && destinationPoint);

  const submitRequest = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!destinationPoint || !pinsReady)
      return setError(hasManagedPickup ? "Place the destination pin on the map." : "Place both the pickup and destination pins on the map.");
    if (!hasManagedPickup && !selectedRiderId) return setError("Choose a nearby rider before continuing.");
    if (quote?.issue === "too-close") return setError("Pickup and destination are the same place. Move one of the pins.");
    if (quote?.issue === "too-far") return setError("This route is outside the current delivery area.");
    setIsSubmitting(true);
    try {
      const accessToken = window.crypto.randomUUID();
      const orderId = await createDeliveryRequest({
        packageCategory: form.packageCategory,
        packageSize: form.packageSize,
        packageDescription: form.packageDescription,
        pickupAddress: pickupPoint ? { street: form.pickupStreet, city: form.pickupCity, coordinates: pickupPoint } : undefined,
        sourceProductId: productId ?? undefined,
        foundDocumentId: foundDocumentId ?? undefined,
        deliveryAddress: { street: form.destinationStreet, city: form.destinationCity, zipCode: "", coordinates: destinationPoint },
        contactName: form.senderName,
        contactPhone: form.senderPhone,
        recipientName: form.recipientName,
        recipientPhone: form.recipientPhone,
        requestedRiderId: selectedRiderId ?? undefined,
        guestAccessToken: accessToken,
        notes: form.notes || undefined,
      });
      setOrder({ id: orderId, amount: selectedRider?.totalDeliveryFee ?? quote?.fee ?? 0 });
      setGuestAccessToken(accessToken);
      setStep(2);
      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare this delivery");
    } finally {
      setIsSubmitting(false);
    }
  };

  const orderData = useQuery(api.orders.getOrderById, order ? { orderId: order.id, guestAccessToken } : "skip");
  const amount = orderData?.totalAmount ?? order?.amount ?? 0;
  const riderCount = riderSummary?.count ?? 0;

  return (
    <main className="min-h-screen bg-background pb-24 lg:pb-0">
      <header className="absolute inset-x-0 top-0 z-30 lg:sticky lg:border-b lg:bg-background/80 lg:backdrop-blur-xl">
        <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4">
          <Link href="/customer" aria-label="Back to marketplace" className="flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-background/90 text-sm font-medium shadow-lg backdrop-blur-xl transition-transform duration-150 ease-out active:scale-95 lg:h-auto lg:w-auto lg:justify-start lg:rounded-none lg:border-0 lg:bg-transparent lg:shadow-none">
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Marketplace</span>
          </Link>
          <div className="hidden items-center gap-2 text-sm font-bold sm:flex sm:text-base">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Zap className="h-4 w-4" />
            </span>
            10minsDelivery
          </div>
          <Badge variant="outline" className="gap-2 border-white/40 bg-background/90 font-medium shadow-lg backdrop-blur-xl lg:bg-transparent lg:shadow-none">
            <span className={`h-2 w-2 rounded-full ${riderCount > 0 ? "bg-emerald-500" : "bg-amber-500"}`} />
            {riderCount} rider{riderCount === 1 ? "" : "s"} online
          </Badge>
        </div>
      </header>

      <div className="mx-auto max-w-[1600px] lg:px-6 lg:py-6 xl:px-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(420px,0.74fr)_minmax(560px,1.26fr)] lg:gap-6">
          {/* Map + live quote — first on mobile, sticky rail on desktop */}
          <aside className="order-1 space-y-4 lg:order-2 lg:sticky lg:top-[88px] lg:self-start">
            <RouteMap
              pickup={pickupPoint}
              destination={destinationPoint}
              routePath={roadPath}
              active={activePin}
              onActiveChange={setActivePin}
              onPick={setPin}
              onLocate={captureLocation}
              locating={locating}
              pickupLocked={hasManagedPickup}
              nearbyRiders={mapRiders}
              selectedRiderId={selectedRiderId}
              onRiderSelect={(userId) => setSelectedRiderId(userId as Id<"users">)}
              className="h-[100svh] rounded-none border-0 sm:h-[620px] sm:rounded-3xl sm:border lg:h-[calc(100svh-112px)] lg:min-h-[640px]"
            />

            {!hasManagedPickup && pickupPoint && (
              <div className="mx-4 rounded-2xl border bg-card p-4 sm:mx-0">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold">Riders near your pickup</p>
                    <p className="text-xs text-muted-foreground">Live locations updated within the last minute</p>
                  </div>
                  <Badge variant="outline">{nearbyRiders?.length ?? 0} nearby</Badge>
                </div>
                {nearbyRiders === undefined ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">Finding nearby riders…</p>
                ) : nearbyRiders.length === 0 ? (
                  <p className="rounded-xl bg-muted/50 p-3 text-xs text-muted-foreground">No online rider is close enough yet. Riders appear after going online and sharing their location.</p>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {nearbyRiders.map((rider) => {
                      const selected = selectedRiderId === rider.userId;
                      return (
                        <button
                          key={rider.userId}
                          type="button"
                          onClick={() => setSelectedRiderId(rider.userId)}
                          aria-pressed={selected}
                          className={`w-full rounded-xl border p-3 text-left transition ${selected ? "border-primary bg-primary/10" : "hover:border-primary/40"}`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold">{rider.name}</p>
                              <p className="text-xs capitalize text-muted-foreground">{rider.vehicleType} · {rider.pickupEtaMinutes} min away · {rider.pickupDistanceKm} km</p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="text-sm font-black text-primary">{rider.totalDeliveryFee ? money(rider.totalDeliveryFee) : `${rider.ratePerKmRwf} RWF/km`}</p>
                              <p className="text-[11px] text-muted-foreground">{rider.ratePerKmRwf} RWF/km</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="mx-4 rounded-2xl border bg-card p-4 sm:mx-0">
              {step === 2 ? (
                <SummaryRows
                  rows={[
                    ["Distance", orderData?.distanceKm ? `${orderData.distanceKm} km` : "—"],
                    ["Riders online", `${riderCount}`],
                  ]}
                  total={["Total to pay", money(amount)]}
                />
              ) : quote ? (
                <SummaryRows
                  rows={[
                    ["Distance by road", routeLoading ? "Measuring…" : `${quote.distanceKm} km`],
                    ["Estimated time", routeLoading ? "Measuring…" : `≈ ${quote.minutes} min`],
                    ["Package size", `${sizes.find((size) => size.value === form.packageSize)?.label}${SIZE_CHARGE_RWF[form.packageSize] ? ` (+${money(SIZE_CHARGE_RWF[form.packageSize])})` : ""}`],
                  ]}
                  total={[selectedRider ? `With ${selectedRider.name}` : "Choose a rider", selectedRider?.totalDeliveryFee ? money(selectedRider.totalDeliveryFee) : "—"]}
                  footnote={
                    quote.source === "estimate"
                      ? "Distance is an estimate right now — the final price uses the measured road route."
                      : selectedRider
                        ? `Includes ${money(selectedRider.riderAmount ?? 0)} rider charge and ${money(selectedRider.platformFee ?? 0)} platform service.`
                        : "Select a nearby rider to lock the final price."
                  }
                />
              ) : (
                <div className="space-y-3">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Route className="h-4 w-4 text-primary" /> Price appears once the route is set
                  </p>
                  <ul className="space-y-2 text-sm text-muted-foreground">
                    {!hasManagedPickup && <Checklist done={Boolean(pickupPoint)} text="Pickup pin placed" />}
                    <Checklist done={Boolean(destinationPoint)} text="Destination pin placed" />
                    {hasManagedPickup && <li className="text-xs">Pickup is handled by the {selectedProduct ? "business" : "finder"}.</li>}
                  </ul>
                </div>
              )}
            </div>

            <div className="hidden gap-2 rounded-2xl border bg-card p-4 lg:grid">
              <Trust icon={<Smartphone />} text="Pay in-app — never hand cash to a rider" />
              <Trust icon={<ShieldCheck />} text="Live tracking and QR-confirmed handover" />
              <Trust icon={<Bike />} text="Dispatched only after payment succeeds" />
            </div>
          </aside>

          {/* Form column */}
          <div className="order-2 min-w-0 px-4 lg:order-1 lg:max-h-[calc(100svh-112px)] lg:overflow-y-auto lg:px-2 lg:pr-3 [scrollbar-width:thin]">
            <div className="mb-6 flex items-center gap-3">
              <StepChip index={1} label="Delivery details" state={step === 1 ? "active" : "done"} />
              <span className="h-px flex-1 bg-border" />
              <StepChip index={2} label="Rider & payment" state={step === 2 ? "active" : "todo"} />
            </div>

            {step === 1 ? (
              <form id="delivery-form" onSubmit={submitRequest} className="space-y-6">
                <Section title="Route" subtitle="Tap the map to drop each pin, or drag a pin to fine-tune it.">
                  <div className="rounded-2xl border bg-card p-4">
                    {hasManagedPickup ? (
                      <div className="mb-4 flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/5 p-3">
                        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold capitalize">{sourceLabel}</p>
                          <p className="text-xs text-muted-foreground">
                            Pickup comes securely from the {selectedProduct ? "business" : "finder"} and is shared only with the assigned rider.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <AddressRow
                        dot="bg-emerald-500"
                        title="Pickup"
                        street={form.pickupStreet}
                        city={form.pickupCity}
                        pinned={Boolean(pickupPoint)}
                        active={activePin === "pickup"}
                        onFocus={() => setActivePin("pickup")}
                        onStreet={(value) => update("pickupStreet", value)}
                        onCity={(value) => update("pickupCity", value)}
                      />
                    )}
                    {!hasManagedPickup && <div className="my-2 ml-[7px] h-5 border-l-2 border-dotted border-border" />}
                    <AddressRow
                      dot="bg-red-500"
                      title="Destination"
                      street={form.destinationStreet}
                      city={form.destinationCity}
                      pinned={Boolean(destinationPoint)}
                      active={activePin === "destination"}
                      onFocus={() => setActivePin("destination")}
                      onStreet={(value) => update("destinationStreet", value)}
                      onCity={(value) => update("destinationCity", value)}
                    />
                  </div>
                </Section>

                {!hasManagedPickup && (
                  <Section title="Package" subtitle="Enough detail for the rider to carry it safely.">
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {categories.map((category) => {
                        const Icon = category.icon;
                        const selected = form.packageCategory === category.value;
                        return (
                          <button
                            type="button"
                            key={category.value}
                            onClick={() => update("packageCategory", category.value)}
                            aria-pressed={selected}
                            className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-xs font-semibold transition ${selected ? "border-primary bg-primary/10 text-foreground" : "text-muted-foreground hover:border-primary/40 hover:text-foreground"}`}
                          >
                            <Icon className={`h-5 w-5 ${selected ? "text-primary" : ""}`} />
                            {category.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {sizes.map((size) => {
                        const selected = form.packageSize === size.value;
                        const charge = SIZE_CHARGE_RWF[size.value];
                        return (
                          <button
                            type="button"
                            key={size.value}
                            onClick={() => update("packageSize", size.value)}
                            aria-pressed={selected}
                            className={`rounded-xl border p-3 text-left transition ${selected ? "border-primary bg-primary/10" : "hover:border-primary/40"}`}
                          >
                            <span className="block text-sm font-bold">{size.label}</span>
                            <span className="block text-xs text-muted-foreground">{size.hint}</span>
                            <span className={`mt-1 block text-xs font-semibold ${charge ? "text-primary" : "text-muted-foreground"}`}>
                              {charge ? `+${charge.toLocaleString()} RWF` : "No extra fee"}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <Field label="What is inside?">
                      <Input
                        required
                        value={form.packageDescription}
                        onChange={(event) => update("packageDescription", event.target.value)}
                        placeholder="Sealed envelope, 2 kg"
                      />
                    </Field>
                  </Section>
                )}

                <Section title="Contacts" subtitle="The rider calls only if directions or handover need it.">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Sender name">
                      <Input required value={form.senderName} onChange={(event) => update("senderName", event.target.value)} placeholder="Your name" />
                    </Field>
                    <Field label="Sender phone">
                      <Input required inputMode="tel" value={form.senderPhone} onChange={(event) => update("senderPhone", event.target.value)} placeholder="078…" />
                    </Field>
                    <Field label="Recipient name">
                      <Input required value={form.recipientName} onChange={(event) => update("recipientName", event.target.value)} placeholder="Who receives it" />
                    </Field>
                    <Field label="Recipient phone">
                      <Input required inputMode="tel" value={form.recipientPhone} onChange={(event) => update("recipientPhone", event.target.value)} placeholder="078…" />
                    </Field>
                  </div>
                  <Field label="Instructions (optional)">
                    <Textarea
                      rows={2}
                      value={form.notes}
                      onChange={(event) => update("notes", event.target.value)}
                      placeholder="Gate colour, floor, fragile handling…"
                    />
                  </Field>
                </Section>

                {error && <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

                <Button size="lg" className="hidden h-13 w-full rounded-xl text-base lg:flex" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <ArrowRight className="mr-2 h-5 w-5" />}
                  Continue to riders and payment
                </Button>
              </form>
            ) : (
              <div className="space-y-5">
                <div>
                  <h1 className="text-2xl font-black tracking-tight sm:text-3xl">A rider can take this delivery</h1>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Payment activates the request. No rider can accept it before your MoMo payment succeeds.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border bg-card p-5">
                    <Bike className="mb-3 h-6 w-6 text-emerald-500" />
                    <p className="text-3xl font-black">{riderCount}</p>
                    <p className="text-sm text-muted-foreground">approved riders available</p>
                  </div>
                  <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
                    <p className="text-sm text-muted-foreground">Total delivery fee</p>
                    <p className="mt-2 text-3xl font-black text-primary">{money(amount)}</p>
                    <p className="text-xs text-muted-foreground">From route distance and package size</p>
                  </div>
                </div>

                <div className="rounded-2xl border bg-card p-5">
                  <div className="space-y-3">
                    <RouteLine dot="bg-emerald-500" label="Pickup" value={hasManagedPickup ? "Verified pickup location" : `${form.pickupStreet}, ${form.pickupCity}`} />
                    <RouteLine dot="bg-red-500" label="Destination" value={`${form.destinationStreet}, ${form.destinationCity}`} />
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-4 border-t pt-4 text-sm">
                    <span className="text-muted-foreground">Item</span>
                    <span className="truncate font-medium capitalize">{sourceLabel ?? form.packageDescription}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-4 text-sm">
                    <span className="text-muted-foreground">Recipient</span>
                    <span className="truncate font-medium">{form.recipientName} · {form.recipientPhone}</span>
                  </div>
                </div>

                {riderCount === 0 && (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-600">
                    No rider is marked available right now. You can pay and enter the queue, but dispatch may take longer.
                  </p>
                )}

                <div className="flex flex-col-reverse gap-3 sm:flex-row">
                  <Button variant="outline" size="lg" className="h-13 sm:w-1/3" onClick={() => setStep(1)}>
                    Edit details
                  </Button>
                  <Button size="lg" className="h-13 flex-1" disabled={!amount} onClick={() => setIsPaying(true)}>
                    <Smartphone className="mr-2 h-5 w-5" />
                    Pay {money(amount)} with MoMo
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile action bar */}
      {step === 1 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-[92px]">
              <p className="text-[11px] text-muted-foreground">{!quote ? "Set the route" : routeLoading ? "Measuring road route…" : `${quote.distanceKm} km · ≈${quote.minutes} min`}</p>
              <p className="text-lg font-black leading-tight">{selectedRider?.totalDeliveryFee ? money(selectedRider.totalDeliveryFee) : "—"}</p>
            </div>
            <Button type="submit" form="delivery-form" size="lg" className="h-12 flex-1 rounded-xl" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <ArrowRight className="mr-2 h-5 w-5" />}
              Continue
            </Button>
          </div>
        </div>
      )}

      {order && (
        <PaymentModal
          isOpen={isPaying}
          onClose={() => setIsPaying(false)}
          orderId={order.id}
          amount={amount}
          paymentMethod="mobile_money"
          customerPhone={form.senderPhone}
          onPaymentComplete={(paymentId) => router.push(`/customer/order-confirmation?orderId=${order.id}&paymentId=${paymentId}`)}
        />
      )}
    </main>
  );
}

export default function CustomerDeliveryRoute() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-muted-foreground">Preparing delivery…</div>}>
      <CustomerDeliveryPage />
    </Suspense>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-bold tracking-tight">{title}</h2>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function AddressRow({
  dot,
  title,
  street,
  city,
  pinned,
  active,
  onFocus,
  onStreet,
  onCity,
}: {
  dot: string;
  title: string;
  street: string;
  city: string;
  pinned: boolean;
  active: boolean;
  onFocus: () => void;
  onStreet: (value: string) => void;
  onCity: (value: string) => void;
}) {
  return (
    <div className={`flex gap-3 rounded-xl p-2 transition ${active ? "bg-muted/50" : ""}`}>
      <span className={`mt-3.5 h-3 w-3 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{title}</span>
          <span className={`flex items-center gap-1 text-[11px] font-semibold ${pinned ? "text-emerald-500" : "text-muted-foreground"}`}>
            {pinned ? <><Check className="h-3 w-3" /> pin set</> : "no pin yet"}
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_0.5fr]">
          <Input required value={street} onFocus={onFocus} onChange={(event) => onStreet(event.target.value)} placeholder="Street, building or landmark" />
          <Input required value={city} onFocus={onFocus} onChange={(event) => onCity(event.target.value)} placeholder="City / district" />
        </div>
      </div>
    </div>
  );
}

function SummaryRows({ rows, total, footnote }: { rows: [string, string][]; total: [string, string]; footnote?: string }) {
  return (
    <div className="space-y-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center justify-between gap-4 text-sm">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-medium">{value}</span>
        </div>
      ))}
      <div className="flex items-center justify-between gap-4 border-t pt-3">
        <span className="text-sm font-semibold">{total[0]}</span>
        <span className="text-xl font-black text-primary">{total[1]}</span>
      </div>
      {footnote && <p className="text-[11px] text-muted-foreground">{footnote}</p>}
    </div>
  );
}

function Checklist({ done, text }: { done: boolean; text: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={`grid h-4 w-4 place-items-center rounded-full border ${done ? "border-emerald-500 bg-emerald-500 text-white" : "border-border"}`}>
        {done && <Check className="h-2.5 w-2.5" />}
      </span>
      <span className={done ? "text-foreground" : ""}>{text}</span>
    </li>
  );
}

function Trust({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span className="text-primary [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
      {text}
    </div>
  );
}

function StepChip({ index, label, state }: { index: number; label: string; state: "active" | "done" | "todo" }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-black ${state === "todo" ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground"}`}
      >
        {state === "done" ? <Check className="h-3 w-3" /> : index}
      </span>
      <span className={`text-xs font-semibold ${state === "active" ? "text-foreground" : "text-muted-foreground"}`}>{label}</span>
    </div>
  );
}

function RouteLine({ dot, label, value }: { dot: string; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${dot}`} />
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className="truncate text-sm font-medium">{value}</p>
      </div>
    </div>
  );
}
