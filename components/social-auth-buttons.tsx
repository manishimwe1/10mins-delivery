"use client"

import { useState } from "react"
import { useSignIn, useSignUp } from "@clerk/nextjs"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"

/**
 * Providers offered on the login and signup pages.
 *
 * Google works out of the box on a Clerk development instance. To offer more,
 * enable the provider under **User & Authentication → Social Connections** in
 * the Clerk dashboard, then add it here — e.g.
 * `{ strategy: "oauth_facebook", label: "Facebook", icon: <FacebookMark /> }`.
 * A provider that isn't enabled in the dashboard will fail at redirect time.
 */
const PROVIDERS = [{ strategy: "oauth_google" as const, label: "Google" }]

function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.06 12.25c0-.85-.08-1.67-.22-2.45H12v4.63h6.2a5.3 5.3 0 0 1-2.3 3.48v2.9h3.72c2.18-2 3.44-4.96 3.44-8.56Z"
      />
      <path
        fill="#34A853"
        d="M12 23.5c3.11 0 5.72-1.03 7.62-2.79l-3.72-2.89c-1.03.69-2.35 1.1-3.9 1.1-3 0-5.54-2.02-6.45-4.74H1.7v2.98A11.5 11.5 0 0 0 12 23.5Z"
      />
      <path
        fill="#FBBC05"
        d="M5.55 14.18a6.9 6.9 0 0 1 0-4.36V6.84H1.7a11.5 11.5 0 0 0 0 10.32l3.85-2.98Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.92c1.69 0 3.21.58 4.4 1.72l3.3-3.3C17.72 1.48 15.11.5 12 .5A11.5 11.5 0 0 0 1.7 6.84l3.85 2.98C6.46 6.94 9 4.92 12 4.92Z"
      />
    </svg>
  )
}

interface SocialAuthButtonsProps {
  /** "signIn" uses an existing account; "signUp" creates one. */
  mode: "signIn" | "signUp"
  /**
   * Account type chosen on the form. Carried through the OAuth redirect as a
   * query param, because nothing else survives the round trip to Google.
   */
  role?: string
  /** Blocks the buttons until the form has enough information (e.g. a role). */
  disabled?: boolean
  disabledHint?: string
}

export function SocialAuthButtons({
  mode,
  role,
  disabled = false,
  disabledHint,
}: SocialAuthButtonsProps) {
  const { signIn, isLoaded: signInLoaded } = useSignIn()
  const { signUp, isLoaded: signUpLoaded } = useSignUp()
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState("")

  const isLoaded = mode === "signIn" ? signInLoaded : signUpLoaded

  const start = async (strategy: (typeof PROVIDERS)[number]["strategy"]) => {
    if (!isLoaded || disabled) return

    setPending(strategy)
    setError("")

    // Where Clerk sends the user once the provider hands them back. The role
    // rides along so /auth/post-auth can apply it.
    const completeUrl = role
      ? `/auth/post-auth?role=${encodeURIComponent(role)}`
      : "/auth/post-auth"

    try {
      const options = {
        strategy,
        redirectUrl: "/auth/sso-callback",
        redirectUrlComplete: completeUrl,
      }

      if (mode === "signIn") {
        await signIn!.authenticateWithRedirect(options)
      } else {
        await signUp!.authenticateWithRedirect(options)
      }
      // On success the browser navigates away; nothing below runs.
    } catch (err: unknown) {
      const message =
        (err as { errors?: { message: string }[] })?.errors?.[0]?.message ??
        "Could not start social sign-in. Please try again."
      setError(message)
      setPending(null)
    }
  }

  return (
    <div className="space-y-3">
      {PROVIDERS.map((provider) => (
        <Button
          key={provider.strategy}
          type="button"
          variant="outline"
          className="w-full bg-transparent"
          disabled={!isLoaded || disabled || pending !== null}
          onClick={() => start(provider.strategy)}
        >
          {pending === provider.strategy ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <span className="mr-2">
              <GoogleMark />
            </span>
          )}
          {mode === "signIn" ? "Continue with " : "Sign up with "}
          {provider.label}
        </Button>
      ))}

      {disabled && disabledHint && (
        <p className="text-xs text-muted-foreground text-center">
          {disabledHint}
        </p>
      )}
      {error && <p className="text-sm text-red-500 text-center">{error}</p>}
    </div>
  )
}
