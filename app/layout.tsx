import type React from "react";
import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import NextTopLoader from "nextjs-toploader";
import { ClerkProvider } from "@clerk/nextjs";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import { Toaster } from "@/components/ui/sonner";
const ClerkProviderCompat = ClerkProvider as unknown as (props: { children: React.ReactNode }) => React.ReactElement;
export const metadata: Metadata = {
  title: "10minsDelivery Rwanda - Send it with a local rider",
  description: "Request a secure local delivery, pay with Mobile Money, and track your rider live in Rwanda.",
  generator: "v0.app",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProviderCompat>
      <html lang="en" suppressHydrationWarning>
        <body
          className={`font-sans ${GeistSans.variable} ${GeistMono.variable}`}
          suppressHydrationWarning
        >
          <div className="app-shell min-h-screen bg-background">
            <NextTopLoader color="#20a651" showSpinner={false} />
            <ConvexClientProvider>{children}</ConvexClientProvider>
            <Toaster richColors position="top-right" closeButton />
          </div>
          <Analytics />
        </body>
      </html>
    </ClerkProviderCompat>
  );
}
