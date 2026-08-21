import Link from "next/link"
import type { ReactNode } from "react"
import { ArrowRight, Home, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

export type ConfirmationStep = {
  icon: ReactNode
  label: string
  body: string
  state?: "complete" | "active" | "upcoming"
}

type WaitingConfirmationPageProps = {
  icon: ReactNode
  iconBadge?: ReactNode
  badge?: string
  eyebrow?: string
  title: string
  description: string
  statusLabel?: string
  metadata?: { label: string; value: string }
  steps: ConfirmationStep[]
  noticeTitle?: string
  noticeBody?: string
  helperText?: string
  secondaryAction?: { label: string; href: string }
  homeHref?: string
}

export function WaitingConfirmationPage({
  icon,
  iconBadge,
  badge = "Confirmation pending",
  eyebrow = "Request received",
  title,
  description,
  statusLabel = "Under review",
  metadata,
  steps,
  noticeTitle = "Your information stays private.",
  noticeBody = "Only authorized team members can review the information attached to this request.",
  helperText = "No action is needed while your request is pending.",
  secondaryAction,
  homeHref = "/",
}: WaitingConfirmationPageProps) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#fffdf8] px-5 py-8 sm:px-8 sm:py-12">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[430px] bg-[radial-gradient(circle_at_50%_0%,rgba(32,166,81,0.16),transparent_68%)]" />
      <div className="relative mx-auto max-w-3xl">
        <nav className="flex items-center justify-between">
          <Link href={homeHref} className="flex items-center gap-2 text-sm font-bold text-[#526057] transition hover:text-primary"><Home className="h-4 w-4" /> Home</Link>
          <span className="rounded-full bg-[#e9f8e7] px-4 py-2 text-xs font-bold text-[#18733a]">{badge}</span>
        </nav>

        <div className="mx-auto mt-14 max-w-xl text-center">
          <div className="relative mx-auto grid h-24 w-24 place-items-center rounded-full bg-[#20a651] text-white shadow-[0_20px_50px_rgba(32,166,81,0.22)] [&_svg]:h-11 [&_svg]:w-11">
            {icon}
            {iconBadge && <span className="absolute -right-1 -top-1 grid h-8 w-8 place-items-center rounded-full border-4 border-[#fffdf8] bg-[#fff1da] text-[#9b6300] [&_svg]:h-4 [&_svg]:w-4">{iconBadge}</span>}
          </div>
          <p className="mt-7 text-sm font-bold uppercase tracking-[0.16em] text-primary">{eyebrow}</p>
          <h1 className="mt-3 text-4xl font-bold leading-[1.02] tracking-[-0.045em] sm:text-5xl">{title}</h1>
          <p className="mx-auto mt-5 max-w-lg text-lg leading-8 text-muted-foreground">{description}</p>
        </div>

        <Card className="mt-10 overflow-hidden border-[#cce7d2] bg-white">
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-center">
              <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Current status</p><p className="mt-2 flex items-center gap-2 text-xl font-bold"><span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#f59e0b]" /> {statusLabel}</p></div>
              {metadata && <div className="rounded-[20px] bg-[#e9f8e7] px-5 py-3 text-sm"><span className="text-muted-foreground">{metadata.label}</span><strong className="ml-2 capitalize">{metadata.value}</strong></div>}
            </div>

            <div className={`mt-7 grid gap-3 ${steps.length === 2 ? "sm:grid-cols-2" : steps.length >= 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
              {steps.map((step) => <ConfirmationStepCard key={step.label} {...step} />)}
            </div>

            <div className="mt-7 flex items-start gap-3 rounded-[20px] bg-[#fff1da] p-5 text-sm leading-6 text-[#6c532b]">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#a66b08]" />
              <p><strong className="text-[#3e3018]">{noticeTitle}</strong> {noticeBody}</p>
            </div>
          </CardContent>
        </Card>

        <div className="mt-7 flex flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-center text-sm text-muted-foreground sm:text-left">{helperText}</p>
          {secondaryAction && <Button asChild variant="outline"><Link href={secondaryAction.href}>{secondaryAction.label} <ArrowRight className="h-4 w-4" /></Link></Button>}
        </div>
      </div>
    </main>
  )
}

function ConfirmationStepCard({ icon, label, body, state = "upcoming" }: ConfirmationStep) {
  return <div className={`rounded-[20px] border p-4 ${state === "active" ? "border-[#f1c36f] bg-[#fff8ea]" : state === "complete" ? "border-[#bfe2c7] bg-[#f1faf2]" : "bg-[#fafaf7]"}`}><span className={`grid h-9 w-9 place-items-center rounded-full ${state === "complete" ? "bg-primary text-white" : state === "active" ? "bg-[#f59e0b] text-white" : "bg-muted text-muted-foreground"} [&_svg]:h-4 [&_svg]:w-4`}>{icon}</span><p className="mt-4 font-bold">{label}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{body}</p></div>
}
