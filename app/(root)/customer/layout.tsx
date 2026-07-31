import React from "react"
import { AuthGuard } from "@/components/auth-guard"

export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <AuthGuard requiredRole="customer">{children}</AuthGuard>
}
