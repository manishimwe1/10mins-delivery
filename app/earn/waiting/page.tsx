"use client"

import Link from "next/link"
import { useUser } from "@clerk/nextjs"
import { useQuery } from "convex/react"
import { ArrowRight, Bike, Check, Clock3, FileCheck2, Loader2, XCircle } from "lucide-react"
import { api } from "@/convex/_generated/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { WaitingConfirmationPage } from "@/components/waiting-confirmation-page"

export default function RiderWaitingPage() {
  const { isLoaded, isSignedIn } = useUser()
  const profile = useQuery(api.couriers.myProfile, isSignedIn ? {} : "skip")

  if (!isLoaded || (isSignedIn && profile === undefined)) {
    return <main className="grid min-h-screen place-items-center bg-[#fffdf8]"><Loader2 className="h-8 w-8 animate-spin text-primary" /></main>
  }

  if (!isSignedIn) {
    return <StateCard title="Sign in to see your application" body="Your rider application status is connected to your account." action="Sign in" href="/auth/login?redirect_url=/earn/waiting" />
  }

  if (!profile) {
    return <StateCard title="No rider application yet" body="Complete the rider application first. You will return here while the team reviews it." action="Apply to ride" href="/earn" />
  }

  if (profile.approved || profile.verificationStatus === "approved") {
    return (
      <StateCard
        approved
        title="You’re approved to ride"
        body="Your rider account is ready. Open your dashboard, set your availability and start receiving nearby delivery requests."
        action="Open rider dashboard"
        href="/rider"
      />
    )
  }

  if (profile.verificationStatus === "rejected") {
    return (
      <StateCard
        rejected
        title="Your application needs attention"
        body="The verification team could not approve the submitted information. Return to the application page to review your details."
        action="Review application"
        href="/earn"
      />
    )
  }

  return <WaitingConfirmationPage
    icon={<Bike />}
    iconBadge={<Clock3 />}
    badge="Application received"
    eyebrow="You’re on the list"
    title="We’re reviewing your rider application."
    description="Your documents were submitted securely. You can leave this page—we’ll keep your status here up to date."
    statusLabel="Under review"
    metadata={{ label: "Vehicle", value: profile.vehicleType }}
    steps={[
      { icon: <Check />, label: "Submitted", body: "Application received", state: "complete" },
      { icon: <FileCheck2 />, label: "Verification", body: "Documents under review", state: "active" },
      { icon: <Bike />, label: "Ready to ride", body: "After approval", state: "upcoming" },
    ]}
    noticeTitle="Your documents stay private."
    noticeBody="Only authorized administrators can review them, and verification files are deleted after a decision."
    helperText="No action is needed while your application is pending."
    secondaryAction={{ label: "Continue as a customer", href: "/customer" }}
  />
}

function StateCard({ title, body, action, href, approved = false, rejected = false }: { title: string; body: string; action: string; href: string; approved?: boolean; rejected?: boolean }) {
  const Icon = rejected ? XCircle : approved ? Check : Clock3
  return <main className="grid min-h-screen place-items-center bg-[radial-gradient(circle_at_top,rgba(32,166,81,0.12),transparent_34rem)] px-5"><Card className="w-full max-w-lg bg-white"><CardContent className="p-8 text-center sm:p-10"><span className={`mx-auto grid h-16 w-16 place-items-center rounded-full ${rejected ? "bg-red-50 text-red-600" : "bg-[#e9f8e7] text-primary"}`}><Icon className="h-8 w-8" /></span><h1 className="mt-6 text-3xl font-bold">{title}</h1><p className="mt-3 leading-7 text-muted-foreground">{body}</p><Button asChild className="mt-7"><Link href={href}>{action} <ArrowRight className="h-4 w-4" /></Link></Button></CardContent></Card></main>
}
