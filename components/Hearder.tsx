"use client"

import { Clock3, MenuIcon } from "lucide-react"
import Link from "next/link"
import { UserMenu } from "./user-menu"
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { useUser } from "@clerk/nextjs"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { ROLE_DESTINATIONS } from "@/lib/role-navigation"

export default function Hearder() {
  const { isSignedIn } = useUser()
  const user = useQuery(api.users.current)
  const destination = user ? ROLE_DESTINATIONS[user.role] : null
  const links = [
    { label: "Shop", href: destination?.href ?? "/customer" },
    { label: "Send", href: "/customer/delivery" },
    { label: "Earn", href: "/earn" },
    { label: "For business", href: "/business" },
  ]

  return (
    <header className="relative z-40 bg-[#fffdf8]/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[76px] max-w-[1224px] items-center justify-between px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-[-0.04em] text-[#17211b]" aria-label="10minsDelivery home">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-[#20a651] text-white"><Clock3 className="h-5 w-5" /></span>
          <span><span className="text-[#20a651]">10mins</span>Delivery</span>
        </Link>
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main navigation">
          {links.map((link) => <Link key={link.label} href={link.href} className="text-sm font-bold text-[#344139] transition hover:text-[#168441]">{link.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-3 md:flex">
          {isSignedIn ? <UserMenu /> : <><Link href="/auth/login" className="px-3 py-2 text-sm font-bold text-[#344139]">Sign in</Link><Link href="/auth/signup" className="rounded-full bg-[#20a651] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#168441]">Get started</Link></>}
        </div>
        <Sheet>
          <SheetTrigger className="grid h-11 w-11 place-items-center rounded-full bg-[#e9f8e7] text-[#18733a] md:hidden" aria-label="Open menu"><MenuIcon className="h-5 w-5" /></SheetTrigger>
          <SheetContent className="border-0 bg-[#fffdf8] text-[#17211b]">
            <SheetHeader><SheetTitle className="text-left text-xl font-bold"><span className="text-[#20a651]">10mins</span>Delivery</SheetTitle></SheetHeader>
            <nav className="mt-10 flex flex-col gap-2">
              {links.map((link) => <SheetClose key={link.label} asChild><Link href={link.href} className="rounded-[20px] px-5 py-4 text-lg font-bold hover:bg-[#e9f8e7]">{link.label}</Link></SheetClose>)}
              {!isSignedIn && <><SheetClose asChild><Link href="/auth/login" className="mt-4 rounded-full border border-[#cfdbd1] px-5 py-3 text-center font-bold">Sign in</Link></SheetClose><SheetClose asChild><Link href="/auth/signup" className="rounded-full bg-[#20a651] px-5 py-3 text-center font-bold text-white">Get started</Link></SheetClose></>}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  )
}
