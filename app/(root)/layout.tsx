import Hearder from "@/components/Hearder";
import React from "react";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-[#fffdf8] text-foreground">
      <Hearder />
      {children}

      <footer className="flex items-center justify-center border-t border-border/70 bg-white py-6 text-sm text-muted-foreground">
        © {new Date().getFullYear()} 10mins delivery
      </footer>
    </main>
  );
}
