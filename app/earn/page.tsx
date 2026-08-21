"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useUser } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, Bike, Car, CheckCircle2, FileCheck2, Footprints, Loader2, LockKeyhole, Store, Upload, WalletCards } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

const vehicles = [
  { value: "motorcycle", label: "Motorcycle", icon: Bike },
  { value: "bicycle", label: "Bicycle", icon: Bike },
  { value: "car", label: "Car", icon: Car },
  { value: "walking", label: "Walking", icon: Footprints },
] as const;

export default function EarnPage() {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useUser();
  const user = useQuery(api.users.current);
  const courierProfile = useQuery(api.couriers.myProfile, isSignedIn ? {} : "skip");
  const apply = useMutation(api.couriers.apply);
  const generateUploadUrl = useMutation(api.couriers.generateVerificationUploadUrl);
  const recordUpload = useMutation(api.couriers.recordVerificationUpload);
  const attachDocuments = useMutation(api.couriers.attachVerificationDocuments);
  const [vehicleType, setVehicleType] = useState<(typeof vehicles)[number]["value"]>("motorcycle");
  const [operatingDistrict, setOperatingDistrict] = useState("");
  const [momoPhone, setMomoPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [identityFile, setIdentityFile] = useState<File | null>(null);
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  const [privacyConsent, setPrivacyConsent] = useState(false);

  const requiresLicense = vehicleType === "motorcycle" || vehicleType === "car";

  useEffect(() => {
    if (!courierProfile || courierProfile.approved || courierProfile.verificationStatus === "rejected") return;
    const needsLicense = courierProfile.vehicleType === "motorcycle" || courierProfile.vehicleType === "car";
    if (courierProfile.idDocumentStorageId && (!needsLicense || courierProfile.licenseDocumentStorageId)) {
      router.replace("/earn/waiting");
    }
  }, [courierProfile, router]);

  const uploadDocument = async (file: File, kind: "identity" | "driving_license") => {
    if (file.size > 8 * 1024 * 1024) throw new Error("Each document must be smaller than 8 MB");
    const uploadUrl = await generateUploadUrl({});
    const response = await fetch(uploadUrl, { method: "POST", headers: { "Content-Type": file.type }, body: file });
    if (!response.ok) throw new Error(`Could not upload ${kind.replace("_", " ")}`);
    const { storageId } = (await response.json()) as { storageId: Id<"_storage"> };
    return await recordUpload({ storageId, kind });
  };

  const prepareVerification = async (mustHaveLicense: boolean) => {
    if (!identityFile) throw new Error("Upload your national ID or resident card");
    if (mustHaveLicense && !licenseFile) throw new Error("Upload the driving licence for this vehicle");
    if (!privacyConsent) throw new Error("Please accept the verification privacy notice");
    const identityUploadId = await uploadDocument(identityFile, "identity");
    const licenseUploadId = mustHaveLicense && licenseFile ? await uploadDocument(licenseFile, "driving_license") : undefined;
    return { identityUploadId, licenseUploadId, privacyConsent };
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const verification = await prepareVerification(requiresLicense);
      await apply({ vehicleType, operatingDistrict, momoPhone, ...verification });
      router.push("/earn/waiting");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit rider application");
    } finally {
      setSubmitting(false);
    }
  };

  const submitDocuments = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const motorVehicle = courierProfile?.vehicleType === "motorcycle" || courierProfile?.vehicleType === "car";
      await attachDocuments(await prepareVerification(motorVehicle));
      setIdentityFile(null);
      setLicenseFile(null);
      setPrivacyConsent(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save verification documents");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isLoaded || (isSignedIn && user === undefined)) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!isSignedIn || !user) {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <Card className="max-w-lg"><CardContent className="p-8 text-center"><WalletCards className="mx-auto h-10 w-10 text-primary" /><h1 className="mt-4 text-3xl font-black">Earn with QuickDelivery</h1><p className="mt-3 text-muted-foreground">Sign in first, then apply as a rider or register a business.</p><Button asChild className="mt-6"><Link href="/auth/login?redirect_url=/earn">Sign in to continue</Link></Button></CardContent></Card>
      </main>
    );
  }

  if (user.role === "delivery_partner") {
    return <StatusCard title="You are an approved rider" body="Go online, set your per-kilometre rate and start receiving nearby delivery requests." action="Open rider dashboard" href="/rider" />;
  }
  if (user.role === "business_owner") {
    return <StatusCard title="Your business account is ready" body="Manage your pickup point and publish products for customer delivery." action="Open business portal" href="/business" />;
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,rgba(32,166,81,0.10),transparent_38%)]">
      <header className="border-b bg-background/80 backdrop-blur-xl"><div className="container mx-auto flex h-16 max-w-6xl items-center justify-between px-4"><Link href="/" className="flex items-center gap-2 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" /> Home</Link><Badge variant="outline">Customer account</Badge></div></header>
      <div className="container mx-auto max-w-6xl px-4 py-12">
        <div className="max-w-2xl"><p className="text-sm font-bold uppercase tracking-[0.18em] text-primary">Work on your terms</p><h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">Choose how you want to earn.</h1><p className="mt-4 text-lg text-muted-foreground">Your account remains a customer account while an application is reviewed. Approved riders receive delivery work; approved businesses sell products with delivery included.</p></div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden border-primary/25 bg-card/90"><CardContent className="p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><Bike className="h-6 w-6" /></div><Badge>Rider</Badge></div>
            <h2 className="mt-5 text-2xl font-black">Deliver and earn per kilometre</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Choose where you operate, set your rate after approval, and receive jobs near your live location.</p>
            {courierProfile ? (
              <div className="mt-6 space-y-4">
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5"><CheckCircle2 className="h-6 w-6 text-amber-500" /><p className="mt-3 font-bold">Application submitted</p><p className="mt-1 text-sm text-muted-foreground">Admin approval is {courierProfile.approved ? "complete" : "pending"}. Vehicle: {courierProfile.vehicleType}.</p></div>
                {!courierProfile.approved && (!courierProfile.idDocumentStorageId || ((courierProfile.vehicleType === "motorcycle" || courierProfile.vehicleType === "car") && !courierProfile.licenseDocumentStorageId)) && (
                  <form onSubmit={submitDocuments} className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
                    <p className="flex items-center gap-2 font-bold"><FileCheck2 className="h-5 w-5 text-primary" />Verification required</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">Your earlier application needs identity documents before an admin can approve it.</p>
                    <VerificationFields requiresLicense={courierProfile.vehicleType === "motorcycle" || courierProfile.vehicleType === "car"} identityFile={identityFile} licenseFile={licenseFile} consent={privacyConsent} onIdentity={setIdentityFile} onLicense={setLicenseFile} onConsent={setPrivacyConsent} />
                    {error && <p className="mt-3 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
                    <Button className="mt-4 h-11 w-full rounded-xl" disabled={submitting}>{submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Submit verification</Button>
                  </form>
                )}
              </div>
            ) : (
              <form onSubmit={submit} className="mt-6 space-y-5">
                <div><Label className="text-xs font-semibold text-muted-foreground">How will you deliver?</Label><div className="mt-2 grid grid-cols-2 gap-2">{vehicles.map((vehicle) => { const Icon = vehicle.icon; const selected = vehicleType === vehicle.value; return <button key={vehicle.value} type="button" onClick={() => setVehicleType(vehicle.value)} className={`flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold transition ${selected ? "border-primary bg-primary/10" : "hover:border-primary/40"}`}><Icon className="h-4 w-4" />{vehicle.label}</button>; })}</div></div>
                <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="district">Area you know best</Label><Input id="district" required value={operatingDistrict} onChange={(event) => setOperatingDistrict(event.target.value)} placeholder="Nyarugenge, Gasabo…" /></div><div className="space-y-2"><Label htmlFor="rider-momo">MoMo payout phone</Label><Input id="rider-momo" required inputMode="tel" value={momoPhone} onChange={(event) => setMomoPhone(event.target.value)} placeholder="078…" /></div></div>
                <VerificationFields requiresLicense={requiresLicense} identityFile={identityFile} licenseFile={licenseFile} consent={privacyConsent} onIdentity={setIdentityFile} onLicense={setLicenseFile} onConsent={setPrivacyConsent} />
                {error && <p className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
                <Button className="h-12 w-full rounded-xl" disabled={submitting}>{submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Apply to become a rider</Button>
              </form>
            )}
          </CardContent></Card>

          <Card className="overflow-hidden bg-card/90"><CardContent className="p-6 sm:p-8"><div className="flex items-start justify-between gap-4"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-500 text-black"><Store className="h-6 w-6" /></div><Badge variant="outline">Business</Badge></div><h2 className="mt-5 text-2xl font-black">Sell products with delivery</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">Register your shop, set its exact pickup point on the map, and publish products after verification.</p><ul className="mt-6 space-y-3 text-sm text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />Products appear in the public marketplace</li><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />Riders collect from your mapped pickup</li><li className="flex gap-2"><CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />Payouts tracked inside the system</li></ul><Button asChild variant="outline" className="mt-8 h-12 w-full rounded-xl"><Link href="/business">Register a business</Link></Button></CardContent></Card>
        </div>
      </div>
    </main>
  );
}

function StatusCard({ title, body, action, href }: { title: string; body: string; action: string; href: string }) {
  return <main className="grid min-h-screen place-items-center px-4"><Card className="max-w-lg"><CardContent className="p-8 text-center"><CheckCircle2 className="mx-auto h-10 w-10 text-primary" /><h1 className="mt-4 text-2xl font-black">{title}</h1><p className="mt-2 text-muted-foreground">{body}</p><Button asChild className="mt-6"><Link href={href}>{action}</Link></Button></CardContent></Card></main>;
}

function VerificationFields({ requiresLicense, identityFile, licenseFile, consent, onIdentity, onLicense, onConsent }: { requiresLicense: boolean; identityFile: File | null; licenseFile: File | null; consent: boolean; onIdentity: (file: File | null) => void; onLicense: (file: File | null) => void; onConsent: (value: boolean) => void }) {
  return (
    <div className="mt-5 space-y-3 border-t pt-5">
      <div className="flex items-start gap-3"><LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><div><p className="text-sm font-bold">Private identity verification</p><p className="text-xs leading-5 text-muted-foreground">Only authorized admins can review these files. They are deleted after a decision.</p></div></div>
      <div className={`grid gap-3 ${requiresLicense ? "sm:grid-cols-2" : ""}`}>
        <DocumentInput label="National ID or resident card" file={identityFile} onChange={onIdentity} />
        {requiresLicense && <DocumentInput label="Driving licence" file={licenseFile} onChange={onLicense} />}
      </div>
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-background/50 p-3 text-xs leading-5 text-muted-foreground">
        <input type="checkbox" checked={consent} onChange={(event) => onConsent(event.target.checked)} className="mt-1 h-4 w-4 accent-primary" />
        <span>I consent to 10minsDelivery using these documents only to verify my rider application and deleting the files after the approval decision.</span>
      </label>
    </div>
  );
}

function DocumentInput({ label, file, onChange }: { label: string; file: File | null; onChange: (file: File | null) => void }) {
  return (
    <label className="group flex min-h-24 cursor-pointer flex-col justify-center rounded-xl border border-dashed bg-background/40 p-3 transition-colors hover:border-primary/60">
      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(event) => onChange(event.target.files?.[0] ?? null)} />
      <span className="flex items-center gap-2 text-xs font-bold"><Upload className="h-4 w-4 text-primary" />{label}</span>
      <span className="mt-1 truncate text-[11px] text-muted-foreground">{file?.name ?? "JPG, PNG, WebP or PDF · max 8 MB"}</span>
    </label>
  );
}
