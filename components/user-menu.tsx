"use client"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { User, LogOut, Settings, WalletCards } from "lucide-react"
import { useClerk, useUser } from "@clerk/nextjs"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import Link from "next/link"

const ROLE_LABEL: Record<string, string> = {
  admin: "admin",
  delivery_partner: "rider",
  business_owner: "business",
  customer: "customer",
}

function getRoleColor(role: string) {
  switch (role) {
    case "admin":
      return "bg-red-500/10 text-red-500 border-red-500/20"
    case "delivery_partner":
      return "bg-blue-500/10 text-blue-500 border-blue-500/20"
    case "business_owner":
      return "bg-amber-500/10 text-amber-500 border-amber-500/20"
    case "customer":
      return "bg-green-500/10 text-green-500 border-green-500/20"
    default:
      return "bg-gray-500/10 text-gray-500 border-gray-500/20"
  }
}

export function UserMenu() {
  const { isLoaded, isSignedIn } = useUser()
  const { signOut } = useClerk()
  const convexUser = useQuery(api.users.current)

  if (!isLoaded) return null

  if (!isSignedIn) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/auth/login">
          <Button variant="outline" size="sm">
            Sign In
          </Button>
        </Link>
        <Link href="/auth/signup">
          <Button size="sm">Sign Up</Button>
        </Link>
      </div>
    )
  }

  const name = convexUser?.name ?? "Account"
  const email = convexUser?.email ?? ""
  const role = convexUser?.role ?? "customer"

  const handleLogout = () => {
    signOut({ redirectUrl: "/" })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="flex items-center gap-2 bg-transparent">
          <User className="h-4 w-4" />
          <span className="hidden sm:inline">{name}</span>
          <Badge className={getRoleColor(role)}>{ROLE_LABEL[role] ?? role}</Badge>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <div className="px-2 py-1.5">
          <p className="text-sm font-medium">{name}</p>
          {email && <p className="text-xs text-muted-foreground">{email}</p>}
        </div>
        <DropdownMenuSeparator />
        {role === "customer" && (
          <DropdownMenuItem asChild>
            <Link href="/earn">
              <WalletCards className="h-4 w-4 mr-2" />
              Earn with QuickDelivery
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem>
          <Settings className="h-4 w-4 mr-2" />
          Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout} className="text-destructive">
          <LogOut className="h-4 w-4 mr-2" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
