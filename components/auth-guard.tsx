"use client"

import type React from "react"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@clerk/nextjs"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { Clock } from "lucide-react"

type Role = "customer" | "delivery_partner" | "admin"

interface AuthGuardProps {
  children: React.ReactNode
  requiredRole?: Role
  redirectTo?: string
}

export function AuthGuard({ children, requiredRole, redirectTo = "/auth/login" }: AuthGuardProps) {
  const router = useRouter()
  const { isLoaded, isSignedIn } = useAuth()
  // Only fetch the Convex user when a specific role is required.
  const convexUser = useQuery(api.users.current, requiredRole ? {} : "skip")

  const roleReady = !requiredRole || convexUser !== undefined
  const roleOk = !requiredRole || convexUser?.role === requiredRole

  useEffect(() => {
    if (!isLoaded) return
    if (!isSignedIn) {
      router.push(redirectTo)
      return
    }
    if (roleReady && !roleOk) {
      router.push("/")
    }
  }, [isLoaded, isSignedIn, roleReady, roleOk, router, redirectTo])

  if (!isLoaded || !isSignedIn || !roleReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <Clock className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    )
  }

  if (!roleOk) {
    return null
  }

  return <>{children}</>
}
