"use client";

import { MapPointPicker } from "@/components/map-point-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, ArrowRight, Bike, Check, Clock3, FileSearch, MapPin, PackagePlus, Store } from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";

type Point = { lat: number; lng: number };

export default function BusinessPortalPage() {
  const business = useQuery(api.businesses.myBusiness);
  const register = useMutation(api.businesses.register);
  const createProduct = useMutation(api.businesses.createProduct);
  const store = useQuery(api.businesses.getBusiness, business?.status === "active" ? { businessId: business._id } : "skip");
  const [point, setPoint] = useState<Point | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [registration, setRegistration] = useState({ name: "", category: "", phone: "", momoPhone: "", address: "", description: "" });
  const [product, setProduct] = useState({ name: "", category: "", description: "", price: "", stock: "", image: "" });

  const updateRegistration = (field: keyof typeof registration, value: string) =>
    setRegistration((current) => ({ ...current, [field]: value }));

  const submitRegistration = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!point) return setError("Tap the map or use your phone location to set the business pickup point.");
    setSaving(true);
    try {
      await register({ ...registration, description: registration.description || undefined, coordinates: point });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not register business");
    } finally {
      setSaving(false);
    }
  };

  const submitProduct = async (event: FormEvent) => {
    event.preventDefault();
    if (!business) return;
    setError("");
    setSaving(true);
    try {
      await createProduct({
        businessId: business._id,
        name: product.name,
        category: product.category,
        description: product.description,
        price: Number(product.price),
        stockQuantity: Number(product.stock),
        imageUrl: product.image ? [product.image] : [],
      });
      setProduct({ name: "", category: "", description: "", price: "", stock: "", image: "" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not publish product");
    } finally {
      setSaving(false);
    }
  };

  if (business === undefined) {
    return <div className="grid min-h-screen place-items-center"><Clock3 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!business) {
    return (
      <main className="h-[100dvh] min-h-[720px] overflow-hidden bg-background">
        <header className="relative z-30 flex h-16 items-center justify-between border-b bg-background/90 px-4 backdrop-blur-xl sm:px-6">
          <Link href="/" className="flex items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
          <div className="flex items-center gap-2 font-black"><Store className="h-5 w-5 text-primary" /> Business delivery portal</div>
          <Badge variant="outline">Application</Badge>
        </header>

        <div className="relative h-[calc(100dvh-4rem)] min-h-[656px]">
          <MapPointPicker
            value={point}
            onChange={setPoint}
            onAddressChange={(address) => updateRegistration("address", address)}
            label="Business pickup"
            className="absolute inset-0 h-full w-full"
            allowCurrentLocation
          />

          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-32 bg-gradient-to-b from-background/40 to-transparent" />

          <section className="absolute inset-x-3 bottom-3 z-20 max-h-[62%] overflow-y-auto rounded-[1.75rem] border bg-background/95 p-5 shadow-2xl backdrop-blur-xl sm:bottom-auto sm:left-6 sm:right-auto sm:top-6 sm:max-h-[calc(100%-3rem)] sm:w-[430px] sm:p-6">
            <div className="mb-5">
              <p className="mb-2 text-[11px] font-black uppercase tracking-[0.18em] text-primary">Earn with 10minsDelivery</p>
              <div className="mb-2 flex items-center justify-between gap-3">
                <h1 className="text-xl font-black tracking-tight">How do you want to join?</h1>
                <span className={`flex items-center gap-1 text-xs font-semibold ${point ? "text-emerald-500" : "text-amber-500"}`}>
                  {point ? <Check className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
                  {point ? "Pickup set" : "Choose pickup"}
                </span>
              </div>
              <p className="text-sm leading-6 text-muted-foreground">Choose the path that matches what you want to do. You can still use the app as a customer.</p>
            </div>

            <div className="mb-6 grid grid-cols-3 gap-2" aria-label="Registration type">
              <JoinChoice icon={<Store />} label="Business" detail="Daily orders" selected />
              <JoinChoice icon={<Bike />} label="Rider" detail="Deliver & earn" href="/earn" />
              <JoinChoice icon={<FileSearch />} label="Finder" detail="Found a document" href="/customer#found-document" />
            </div>

            <div className="mb-5 border-t pt-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-black tracking-tight">Register your business</h2>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">For shops and teams that need recurring delivery pickup.</p>
                </div>
                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">Selected</span>
              </div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">Tap the map where riders collect orders. We fill the closest Google address; replace it with a better-known landmark when useful.</p>
            </div>

            <form onSubmit={submitRegistration} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Business name"><Input required value={registration.name} onChange={(event) => updateRegistration("name", event.target.value)} placeholder="Kigali Fresh Market" /></Field>
                <Field label="Category"><Input required value={registration.category} onChange={(event) => updateRegistration("category", event.target.value)} placeholder="Pharmacy, restaurant…" /></Field>
                <Field label="Contact phone"><Input required inputMode="tel" value={registration.phone} onChange={(event) => updateRegistration("phone", event.target.value)} placeholder="078…" /></Field>
                <Field label="MoMo payout phone"><Input required inputMode="tel" value={registration.momoPhone} onChange={(event) => updateRegistration("momoPhone", event.target.value)} placeholder="078…" /></Field>
              </div>
              <Field label="Pickup address or known landmark">
                <Input required value={registration.address} onChange={(event) => updateRegistration("address", event.target.value)} placeholder="Tap the map to fill this automatically" />
              </Field>
              <Field label="Short description (optional)">
                <Textarea rows={2} value={registration.description} onChange={(event) => updateRegistration("description", event.target.value)} placeholder="What do you sell?" />
              </Field>
              {error && <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
              <Button className="h-12 w-full rounded-xl text-base" disabled={saving}>{saving ? "Submitting…" : "Submit for approval"}</Button>
            </form>
          </section>
        </div>
      </main>
    );
  }

  if (business.status !== "active") {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <Card className="max-w-xl text-center"><CardContent className="p-10"><Clock3 className="mx-auto mb-4 h-10 w-10 text-amber-500" /><h1 className="text-2xl font-black">Approval pending</h1><p className="mt-2 text-muted-foreground">{business.name} will be able to publish products after platform verification.</p><Button asChild variant="outline" className="mt-6"><Link href="/">Return home</Link></Button></CardContent></Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen">
      <header className="border-b"><div className="container mx-auto flex h-20 items-center justify-between px-4"><Link href="/" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Home</Link><span className="font-black">Business delivery portal</span></div></header>
      <div className="container mx-auto max-w-5xl px-4 py-10">
        <div className="mb-8 flex items-end justify-between"><div><Badge>Active business</Badge><h1 className="mt-3 text-3xl font-black">{business.name}</h1></div><p className="text-sm text-muted-foreground">{store?.products.length ?? 0} published products</p></div>
        <div className="grid gap-7 lg:grid-cols-[0.8fr_1.2fr]">
          <Card><CardHeader><CardTitle className="flex items-center gap-2"><PackagePlus className="text-primary" /> Publish a product</CardTitle></CardHeader><CardContent><form onSubmit={submitProduct} className="space-y-4"><Field label="Product name"><Input required value={product.name} onChange={(e) => setProduct((v) => ({ ...v, name: e.target.value }))} /></Field><Field label="Category"><Input required value={product.category} onChange={(e) => setProduct((v) => ({ ...v, category: e.target.value }))} /></Field><Field label="Description"><Textarea required value={product.description} onChange={(e) => setProduct((v) => ({ ...v, description: e.target.value }))} /></Field><div className="grid grid-cols-2 gap-3"><Field label="Price (RWF)"><Input required type="number" min="1" value={product.price} onChange={(e) => setProduct((v) => ({ ...v, price: e.target.value }))} /></Field><Field label="Stock"><Input required type="number" min="0" value={product.stock} onChange={(e) => setProduct((v) => ({ ...v, stock: e.target.value }))} /></Field></div><Field label="Image URL (optional)"><Input value={product.image} onChange={(e) => setProduct((v) => ({ ...v, image: e.target.value }))} /></Field>{error && <p className="text-sm text-destructive">{error}</p>}<Button className="w-full" disabled={saving}>Publish product</Button></form></CardContent></Card>
          <div className="grid content-start gap-4 sm:grid-cols-2">{store?.products.map((item) => <Card key={item._id}><CardContent className="p-5"><Badge variant="outline">{item.category}</Badge><h2 className="mt-3 font-black">{item.name}</h2><p className="mt-2 text-sm text-muted-foreground">{item.price.toLocaleString()} RWF · {item.stock_quantity} available</p></CardContent></Card>)}</div>
        </div>
      </div>
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs font-semibold text-muted-foreground">{label}</Label>{children}</div>;
}

function JoinChoice({ icon, label, detail, href, selected = false }: { icon: React.ReactNode; label: string; detail: string; href?: string; selected?: boolean }) {
  const content = (
    <>
      <span className={`grid h-9 w-9 place-items-center rounded-xl ${selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"} [&_svg]:h-4 [&_svg]:w-4`}>{icon}</span>
      <span className="mt-2 block text-xs font-black">{label}</span>
      <span className="mt-0.5 block text-[10px] leading-4 text-muted-foreground">{detail}</span>
      {!selected && <ArrowRight className="absolute right-2 top-2 h-3 w-3 text-muted-foreground" />}
    </>
  );
  const className = `relative min-h-[108px] rounded-2xl border p-2.5 text-left transition-[transform,border-color,background-color] duration-150 ease-out active:scale-[0.97] ${selected ? "border-primary bg-primary/8" : "bg-card/60 hover:border-primary/50"}`;
  return href ? <Link href={href} className={className}>{content}</Link> : <div className={className} aria-current="true">{content}</div>;
}
