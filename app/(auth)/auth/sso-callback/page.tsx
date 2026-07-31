"use client"

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs"
import { Clock } from "lucide-react"

/**
 * Landing point for the OAuth provider redirect.
 *
 * Clerk's component finishes the handshake and then forwards to the
 * `redirectUrlComplete` given when the flow started (/auth/post-auth). Nothing
 * here is interactive — it exists so the user sees something while that
 * happens.
 */
export default function SSOCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <Clock className="h-8 w-8 animate-spin text-primary mx-auto mb-4" />
        <p className="text-muted-foreground">Completing sign-in…</p>
      </div>
      <AuthenticateWithRedirectCallback />
    </div>
  )
}
