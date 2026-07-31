"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { Clock } from "lucide-react"

const LANDING: Record<string, string> = {
  customer: "/customer",
  delivery_partner: "/rider",
  admin: "/admin",
}

/**
 * Signup form value → a role the client is allowed to claim.
 *
 * Only "customer" qualifies. `users.setRole` deliberately refuses to grant
 * delivery_partner or admin: a self-service rider signup would let anyone see
 * live customer addresses and phone numbers by picking "Rider" on the form.
 * Rider accounts are granted from the database / admin side instead.
 */
function toConvexRole(raw: string | null): "customer" | null {
  return raw === "customer" ? "customer" : null
}

function PostAuth() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { isAuthenticated, isLoading } = useConvexAuth()

  const requestedRole = toConvexRole(searchParams.get("role"))
  const convexUser = useQuery(api.users.current, isAuthenticated ? {} : "skip")
  const setRole = useMutation(api.users.setRole)

  const [error, setError] = useState("")
  // The user row is created by StoreUserOnSignIn, which races us; guard so the
  // role claim fires exactly once regardless of how many renders that causes.
  const claimed = useRef(false)

  useEffect(() => {
    if (isLoading) return

    if (!isAuthenticated) {
      router.replace("/auth/login")
      return
    }

    // Wait for StoreUserOnSignIn to create the row.
    if (convexUser === undefined || convexUser === null) return

    const finish = (role: string) => router.replace(LANDING[role] ?? "/")

    if (!requestedRole || convexUser.role === requestedRole) {
      finish(convexUser.role)
      return
    }

    if (claimed.current) return
    claimed.current = true

    setRole({ role: requestedRole })
      .then(finish)
      .catch((err) => {
        console.error("Failed to set account type:", err)
        setError("We couldn't set your account type. Taking you to the app…")
        setTimeout(() => finish(convexUser.role), 2000)
      })
  }, [
    isLoading,
    isAuthenticated,
    convexUser,
    requestedRole,
    setRole,
    router,
  ])

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <Clock className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
        <p className="text-muted-foreground">
          {error || "Setting up your account…"}
        </p>
      </div>
    </div>
  )
}

/**
 * Where OAuth users land once Clerk has signed them in.
 *
 * Applies the account type chosen before the redirect (it can't survive the
 * round trip to the provider any other way) and forwards to the right
 * dashboard.
 */
export default function PostAuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Clock className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <PostAuth />
    </Suspense>
  )
}
