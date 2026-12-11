"use client";

import { MapPointPicker } from "@/components/map-point-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { useConvexAuth } from "convex/react";
import { Bike, FileSearch, MapPin, Package, Plus, Search, Send, ShieldCheck, Store, WalletCards } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type Point = { lat: number; lng: number };

export default function DeliveryMarketplacePage() {
  const { isAuthenticated } = useConvexAuth();
  const products = useQuery(api.products.getProducts);
  const foundDocuments = useQuery(api.foundDocuments.listPublished);
  const finderEarnings = useQuery(api.foundDocuments.myEarnings, isAuthenticated ? {} : "skip");
  const publishDocument = useMutation(api.foundDocuments.publish);
  const [tab, setTab] = useState<"products" | "documents">("products");
  const [search, setSearch] = useState("");
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [pickupPoint, setPickupPoint] = useState<Point | null>(null);
  const [document, setDocument] = useState({ type: "national_id", holderName: "", hint: "", area: "", street: "", city: "Kigali" });

  useEffect(() => {
    if (window.location.hash !== "#found-document") return;
    setTab("documents");
    setPublishOpen(true);
  }, []);

  const visibleProducts = (products ?? []).filter((product) => product.businessId && `${product.name} ${product.category}`.toLowerCase().includes(search.toLowerCase()));
  const visibleDocuments = (foundDocuments ?? []).filter((item) => `${item.holderNameMasked} ${item.documentType} ${item.foundArea}`.toLowerCase().includes(search.toLowerCase()));

  const submitFoundDocument = async (event: FormEvent) => {
    event.preventDefault(); setPublishError("");
    if (!pickupPoint) return setPublishError("Place the private pickup pin on the map.");
    setPublishing(true);
    try {
      await publishDocument({ documentType: document.type as "national_id" | "driving_license" | "passport" | "bank_card" | "certificate" | "other", holderName: document.holderName, identifyingHint: document.hint, foundArea: document.area, pickupAddress: { street: document.street, city: document.city, coordinates: pickupPoint } });
      setPublishOpen(false); setDocument({ type: "national_id", holderName: "", hint: "", area: "", street: "", city: "Kigali" }); setPickupPoint(null);
    } catch (error) { setPublishError(error instanceof Error ? error.message : "Could not publish document"); }
    finally { setPublishing(false); }
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_80%_0%,rgba(32,166,81,0.10),transparent_32%)]">
      <header className="border-b bg-background/85 backdrop-blur-xl"><div className="container mx-auto flex min-h-20 items-center justify-between gap-4 px-4"><Link href="/" className="font-black"><span className="text-primary">10mins</span>Delivery</Link><Link href="/customer/delivery"><Button><Send className="mr-2 h-4 w-4" />Send my parcel</Button></Link></div></header>
      <section className="container mx-auto px-4 py-10 sm:py-14">
        <div className="grid items-end gap-8 lg:grid-cols-[1fr_0.65fr]">
          <div><Badge className="mb-5">Rwanda&apos;s delivery marketplace</Badge><h1 className="max-w-4xl text-4xl font-black tracking-[-0.04em] sm:text-6xl">Find it, buy it, or send it. A rider handles the journey.</h1><p className="mt-5 max-w-2xl text-lg text-muted-foreground">Order one product directly from a local business, recover a found document, or create your own delivery. No cart and no cash handed to riders.</p></div>
          <Card className="border-primary/20 bg-primary/5"><CardContent className="grid grid-cols-2 gap-4 p-5"><div><WalletCards className="mb-3 h-6 w-6 text-primary" /><p className="text-2xl font-black">{(finderEarnings?.available ?? 0).toLocaleString()}</p><p className="text-xs text-muted-foreground">RWF finder rewards</p></div><div><ShieldCheck className="mb-3 h-6 w-6 text-primary" /><p className="font-bold">Protected payment</p><p className="text-xs text-muted-foreground">Released after QR handover</p></div></CardContent></Card>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <ActionCard icon={<Store />} title="Shop products" body="Businesses publish products; order one for direct delivery." active={tab === "products"} onClick={() => setTab("products")} />
          <ActionCard icon={<FileSearch />} title="Found documents" body="Search safely and request delivery if yours is listed." active={tab === "documents"} onClick={() => setTab("documents")} />
          <Link href="/customer/delivery"><ActionCard icon={<Bike />} title="Send my own item" body="Create a pickup-to-destination delivery request." /></Link>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h2 className="text-2xl font-black">{tab === "products" ? "Products ready for delivery" : "Documents people have found"}</h2><p className="text-sm text-muted-foreground">{tab === "products" ? "Product price and delivery fee are paid together." : "Sensitive numbers and the exact pickup location stay private."}</p></div><div className="flex gap-2"><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input className="w-full pl-9 sm:w-64" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search…" /></div>{tab === "documents" && <Dialog open={publishOpen} onOpenChange={setPublishOpen}><DialogTrigger asChild><Button variant="outline"><Plus className="mr-2 h-4 w-4" />I found a document</Button></DialogTrigger><DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto"><DialogHeader><DialogTitle>Publish a found document safely</DialogTitle><DialogDescription>We mask the owner&apos;s name and never show the exact pickup pin publicly. You earn 1,000 RWF after verified delivery.</DialogDescription></DialogHeader><form onSubmit={submitFoundDocument} className="space-y-4"><Field label="Document type"><Select value={document.type} onValueChange={(value) => setDocument((current) => ({ ...current, type: value }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="national_id">National ID</SelectItem><SelectItem value="driving_license">Driving licence</SelectItem><SelectItem value="passport">Passport</SelectItem><SelectItem value="bank_card">Bank card</SelectItem><SelectItem value="certificate">Certificate</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></Field><Field label="Name shown on document"><Input required value={document.holderName} onChange={(event) => setDocument((current) => ({ ...current, holderName: event.target.value }))} placeholder="It will be masked publicly" /></Field><Field label="Safe identifying hint"><Input required value={document.hint} onChange={(event) => setDocument((current) => ({ ...current, hint: event.target.value }))} placeholder="Example: last 3 digits 482 — never full number" /></Field><div className="grid gap-3 sm:grid-cols-2"><Field label="Public area found"><Input required value={document.area} onChange={(event) => setDocument((current) => ({ ...current, area: event.target.value }))} placeholder="Kimironko" /></Field><Field label="Private pickup landmark"><Input required value={document.street} onChange={(event) => setDocument((current) => ({ ...current, street: event.target.value }))} placeholder="Kept private" /></Field></div><MapPointPicker value={pickupPoint} onChange={setPickupPoint} label="Private document pickup" />{publishError && <p className="text-sm text-destructive">{publishError}</p>}<Button className="w-full" disabled={publishing}>{publishing ? "Publishing…" : "Publish found document"}</Button></form></DialogContent></Dialog>}</div></div>

        {tab === "products" ? <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{visibleProducts.map((product) => <Card key={product._id} className="overflow-hidden border-border/60 bg-card/70"><div className="relative aspect-[4/3] bg-muted">{product.image_url[0] ? <Image src={product.image_url[0]} alt={product.name} fill className="object-cover" /> : <Package className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />}</div><CardContent className="p-5"><p className="text-xs font-bold uppercase tracking-wider text-primary">{product.category}</p><h3 className="mt-1 text-lg font-black">{product.name}</h3><p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{product.description}</p><div className="mt-5 flex items-center justify-between"><span className="text-xl font-black">{product.price.toLocaleString()} RWF</span><Badge variant="outline">{product.stock_quantity} left</Badge></div><Link href={`/customer/delivery?productId=${product._id}`}><Button className="mt-4 w-full" disabled={product.stock_quantity < 1}>Order & deliver</Button></Link></CardContent></Card>)}</div> : <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{visibleDocuments.map((item) => <Card key={item._id} className="border-amber-500/20 bg-card/70"><CardContent className="p-6"><div className="flex items-start justify-between"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-500/10 text-amber-500"><FileSearch /></span><Badge variant="outline">Finder reward {item.finderCommission.toLocaleString()} RWF</Badge></div><p className="mt-5 text-xs font-bold uppercase tracking-wider text-amber-500">{item.documentType.replaceAll("_", " ")}</p><h3 className="mt-1 text-xl font-black">{item.holderNameMasked}</h3><p className="mt-2 text-sm text-muted-foreground">Hint: {item.identifyingHint}</p><p className="mt-4 flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-primary" />Found around {item.foundArea}</p><Link href={`/customer/delivery?foundDocumentId=${item._id}`}><Button className="mt-5 w-full">This is mine — deliver it</Button></Link></CardContent></Card>)}</div>}
        {((tab === "products" && visibleProducts.length === 0) || (tab === "documents" && visibleDocuments.length === 0)) && <div className="mt-6 rounded-3xl border border-dashed p-16 text-center text-muted-foreground">Nothing matching your search is published yet.</div>}
      </section>
    </main>
  );
}

function ActionCard({ icon, title, body, active, onClick }: { icon: React.ReactNode; title: string; body: string; active?: boolean; onClick?: () => void }) { return <button type="button" onClick={onClick} className={`h-full w-full rounded-2xl border p-5 text-left transition hover:-translate-y-0.5 ${active ? "border-primary bg-primary/10" : "bg-card/60 hover:border-primary/40"}`}><span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary [&_svg]:h-5 [&_svg]:w-5">{icon}</span><span className="block font-black">{title}</span><span className="mt-1 block text-sm text-muted-foreground">{body}</span></button>; }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div>; }
