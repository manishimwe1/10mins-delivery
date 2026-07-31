import React from "react"
import { AuthGuard } from "@/components/auth-guard"

export default function RiderLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <AuthGuard requiredRole="delivery_partner">{children}</AuthGuard>
}
