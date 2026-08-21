"use client";

import { Suspense, useState } from "react";
import { useMutation } from "convex/react";
import { useSearchParams, useRouter } from "next/navigation";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, QrCode, ShieldCheck } from "lucide-react";

function ConfirmScannedDelivery() {
  const params = useSearchParams();
  const router = useRouter();
  const confirmDelivery = useMutation(api.deliveryProofs.confirmDelivery);
  const orderId = params.get("orderId") as Id<"orders"> | null;
  const proofId = params.get("proofId") as Id<"delivery_proofs"> | null;
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<{ earningAmount: number } | null>(null);
  const [error, setError] = useState("");

  const confirm = async () => {
    if (!orderId || !proofId) return;
    setWorking(true);
    setError("");
    try {
      setResult(await confirmDelivery({ orderId, proofId }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delivery could not be confirmed");
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="container mx-auto flex min-h-[75vh] max-w-lg items-center px-4 py-10">
      <Card className="w-full border-primary/25">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15">
            {result ? <CheckCircle className="h-7 w-7 text-emerald-500" /> : <QrCode className="h-7 w-7 text-primary" />}
          </div>
          <CardTitle>{result ? "Delivery confirmed" : "Customer QR scanned"}</CardTitle>
          <CardDescription>
            {result ? "The order is complete and your earning is now available." : "Confirm only after the complete order has been handed to the customer."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {result ? (
            <div className="rounded-xl bg-emerald-500/10 p-5 text-center">
              <p className="text-sm text-muted-foreground">Earning credited</p>
              <p className="text-3xl font-black text-emerald-500">{result.earningAmount.toLocaleString()} RWF</p>
            </div>
          ) : (
            <>
              <div className="flex gap-3 rounded-xl border p-4 text-sm text-muted-foreground">
                <ShieldCheck className="h-5 w-5 shrink-0 text-primary" />
                The server will verify payment, assignment, order state, code expiry and prior use.
              </div>
              <Button onClick={confirm} disabled={working || !orderId || !proofId} className="w-full" size="lg">
                {working ? "Verifying..." : "Confirm completed handover"}
              </Button>
            </>
          )}
          {error && <p className="text-sm text-destructive text-center">{error}</p>}
          <Button variant="outline" className="w-full" onClick={() => router.replace("/rider")}>Return to rider dashboard</Button>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ConfirmDeliveryPage() {
  return <Suspense fallback={<div className="p-8 text-center">Opening confirmation…</div>}><ConfirmScannedDelivery /></Suspense>;
}
