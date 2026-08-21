"use client"

import Link from "next/link"
import { useUser } from "@clerk/nextjs"
import { useQuery } from "convex/react"
import { ArrowRight } from "lucide-react"
import { api } from "@/convex/_generated/api"
import { ROLE_DESTINATIONS } from "@/lib/role-navigation"
import { Button } from "@/components/ui/button"

export function RoleAwareHomeActions() {
  const { isLoaded, isSignedIn } = useUser()
  const user = useQuery(api.users.current)

  if (!isLoaded || (isSignedIn && user === undefined)) {
    return (
      <div className="mt-9 flex">
        <Button disabled size="lg" className="h-14 rounded-full bg-[#20a651] px-8 text-base text-white">
          Loading your workspace…
        </Button>
      </div>
    )
  }

  if (!isSignedIn || !user) {
    return (
      <div className="mt-9 flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg" className="h-14 rounded-full bg-[#20a651] px-8 text-base font-bold text-white hover:bg-[#168441]">
          <Link href="/auth/login">
            Sign in to request delivery <ArrowRight className="ml-2 h-4 w-4" />
          </Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="h-14 rounded-full border-[#c9d6cc] bg-transparent px-8 text-base font-bold text-[#17211b] hover:bg-[#e9f8e7]">
          <Link href="/auth/signup">Create account</Link>
        </Button>
      </div>
    )
  }

  const destination = ROLE_DESTINATIONS[user.role]

  return (
    <div className="mt-9 flex">
      <Button asChild size="lg" className="h-14 rounded-full bg-[#20a651] px-8 text-base font-bold text-white hover:bg-[#168441]">
        <Link href={destination.href}>
          {destination.cta} <ArrowRight className="ml-2 h-4 w-4" />
        </Link>
      </Button>
    </div>
  )
}
