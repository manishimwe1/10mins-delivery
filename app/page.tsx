import Image from "next/image"
import Link from "next/link"
import type { ReactNode } from "react"
import Hearder from "@/components/Hearder"
import { RoleAwareHomeActions } from "@/components/role-aware-home-actions"
import { ArrowRight, Bike, Check, Clock3, MapPin, PackageCheck, ShieldCheck, ShoppingBag, Store } from "lucide-react"

const pathways = [
  { icon: ShoppingBag, eyebrow: "Marketplace", title: "Shop local favourites", body: "Groceries, meals and everyday essentials from trusted businesses near you.", action: "Start shopping", href: "/customer", color: "bg-[#e9f8e7]" },
  { icon: PackageCheck, eyebrow: "On-demand delivery", title: "Send almost anything", body: "From documents to forgotten keys—request a verified local rider in minutes.", action: "Request a rider", href: "/customer/delivery", color: "bg-[#fff1da]" },
  { icon: Bike, eyebrow: "Flexible work", title: "Ride. Deliver. Earn.", body: "Choose your area, set your availability and earn with every completed trip.", action: "Become a rider", href: "/earn", color: "bg-[#e4f4ef]" },
]

export default function HomePage() {
  return (
    <div className="landing-page min-h-screen bg-[#fffdf8] text-[#17211b]">
      <Hearder />
      <main>
        <section className="relative overflow-hidden px-5 pb-16 pt-10 sm:px-8 lg:pb-24 lg:pt-16">
          <div className="landing-grain pointer-events-none absolute inset-0" />
          <div className="mx-auto grid max-w-[1224px] items-center gap-14 lg:grid-cols-[0.92fr_1.08fr]">
            <div className="relative z-10 max-w-[620px]">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full bg-[#e9f8e7] px-4 py-2 text-sm font-bold text-[#18733a]"><MapPin className="h-4 w-4" /> Built for Rwanda, block by block</div>
              <h1 className="text-balance text-[3.55rem] font-bold leading-[0.94] tracking-[-0.055em] sm:text-[4.6rem] lg:text-[5.35rem]">Your city, <span className="text-[#20a651]">delivered.</span></h1>
              <p className="mt-7 max-w-[560px] text-lg leading-8 text-[#526057] sm:text-xl">Shop nearby businesses or send a package across town. A trusted local rider gets it there—fast, tracked and paid securely with MoMo.</p>
              <RoleAwareHomeActions />
              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium text-[#5d685f]"><span className="flex items-center gap-1.5"><Check className="h-4 w-4 text-[#20a651]" /> Price shown upfront</span><span className="flex items-center gap-1.5"><Check className="h-4 w-4 text-[#20a651]" /> Live rider tracking</span></div>
            </div>

            <div className="relative mx-auto h-[490px] w-full max-w-[610px] sm:h-[560px]">
              <div className="absolute left-[8%] top-[5%] h-[88%] w-[84%] rotate-[-3deg] rounded-[48px] bg-[#dff3dc]" />
              <div className="absolute inset-x-[14%] inset-y-[4%] overflow-hidden rounded-[42px] bg-[#163d29] shadow-[0_28px_70px_rgba(22,61,41,0.22)]">
                <div className="absolute inset-x-0 top-0 h-[44%] bg-[radial-gradient(circle_at_70%_20%,#5fce78,transparent_38%),linear-gradient(145deg,#1b5c38,#123222)]" />
                <div className="absolute left-8 top-8 text-white"><p className="text-sm font-semibold text-white/70">Arriving in</p><p className="mt-1 text-4xl font-bold tracking-[-0.04em]">8 min</p></div>
                <div className="absolute right-7 top-7 grid h-14 w-14 place-items-center rounded-full bg-white text-[#20a651] shadow-lg"><Bike className="h-7 w-7" /></div>
                <div className="absolute inset-x-5 bottom-5 rounded-[28px] bg-[#fffdf8] p-5">
                  <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.12em] text-[#20a651]">Your order</p><h2 className="mt-1 text-xl font-bold">Fresh essentials</h2></div><span className="rounded-full bg-[#e9f8e7] px-3 py-1 text-xs font-bold text-[#18733a]">On the way</span></div>
                  <div className="mt-4 grid grid-cols-3 gap-3"><ProductImage src="/fresh-bananas.jpg" alt="Fresh bananas" /><ProductImage src="/red-tomatoes.jpg" alt="Fresh tomatoes" /><ProductImage src="/rustic-bread-loaf.png" alt="Fresh bread" /></div>
                  <div className="mt-5 flex items-center gap-3 border-t border-[#dce3dc] pt-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-[#20a651] text-white"><MapPin className="h-5 w-5" /></span><div className="min-w-0 flex-1"><p className="text-sm font-bold">Rider is nearby</p><p className="truncate text-xs text-[#657068]">Heading to your pinned location</p></div><span className="text-sm font-bold">2.4 km</span></div>
                </div>
              </div>
              <div className="absolute bottom-[12%] left-0 rounded-[20px] bg-white p-4 shadow-[0_18px_45px_rgba(30,60,40,0.16)]"><div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-full bg-[#fff1da] text-[#8c5d13]"><ShieldCheck /></span><div><p className="text-xs text-[#687269]">Payment</p><p className="font-bold">MoMo secured</p></div></div></div>
              <div className="absolute right-0 top-[24%] rounded-[20px] bg-white p-4 shadow-[0_18px_45px_rgba(30,60,40,0.16)]"><p className="text-xs text-[#687269]">Delivery status</p><p className="mt-1 flex items-center gap-2 font-bold"><span className="h-2 w-2 animate-pulse rounded-full bg-[#20a651]" /> Live tracking</p></div>
            </div>
          </div>
        </section>

        <section id="services" className="px-5 py-16 sm:px-8 lg:py-24"><div className="mx-auto max-w-[1224px]"><div className="mb-10 max-w-2xl"><p className="text-sm font-bold uppercase tracking-[0.16em] text-[#168441]">One app, more possibilities</p><h2 className="mt-3 text-4xl font-bold tracking-[-0.04em] sm:text-5xl">What can we move for you?</h2></div><div className="grid gap-5 lg:grid-cols-3">{pathways.map(({ icon: Icon, ...item }) => <article key={item.title} className={`${item.color} group flex min-h-[390px] flex-col rounded-[20px] p-7 sm:p-9`}><div className="grid h-16 w-16 place-items-center rounded-full bg-white/80"><Icon className="h-7 w-7" /></div><div className="mt-auto pt-12"><p className="text-xs font-bold uppercase tracking-[0.15em] text-[#667168]">{item.eyebrow}</p><h3 className="mt-3 text-3xl font-bold leading-tight tracking-[-0.035em]">{item.title}</h3><p className="mt-3 leading-7 text-[#536057]">{item.body}</p><Link href={item.href} className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#20a651] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#168441]">{item.action}<ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></Link></div></article>)}</div></div></section>

        <section className="bg-[#163d29] px-5 py-16 text-white sm:px-8 lg:py-24"><div className="mx-auto grid max-w-[1224px] items-center gap-12 lg:grid-cols-2"><div><p className="text-sm font-bold uppercase tracking-[0.16em] text-[#83da98]">Made for real streets</p><h2 className="mt-4 max-w-xl text-4xl font-bold leading-[1.03] tracking-[-0.045em] sm:text-5xl">From pickup pin to doorstep, you’re always in the loop.</h2><p className="mt-6 max-w-lg text-lg leading-8 text-white/70">Local knowledge meets precise location. Share a familiar landmark, follow your rider in real time, and confirm every handover securely.</p><Link href="/customer/delivery" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 font-bold text-[#163d29] hover:bg-[#e9f8e7]">Send a package <ArrowRight className="h-4 w-4" /></Link></div><div className="grid gap-4 sm:grid-cols-2"><ProofCard icon={<MapPin />} value="Pinned" label="Exact pickup & drop-off" /><ProofCard icon={<Clock3 />} value="Live" label="Status at every step" /><ProofCard icon={<ShieldCheck />} value="Secure" label="QR-confirmed delivery" /><ProofCard icon={<Store />} value="Local" label="Businesses you know" /></div></div></section>

        <section className="bg-[#e9f8e7] px-5 py-16 text-center sm:px-8 lg:py-24"><div className="mx-auto max-w-3xl"><Bike className="mx-auto h-12 w-12 text-[#20a651]" /><h2 className="mt-5 text-4xl font-bold tracking-[-0.045em] sm:text-5xl">Your route. Your time. Your earnings.</h2><p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-[#536057]">Know your neighborhood by heart? Turn that knowledge into flexible income as a trusted 10minsDelivery rider.</p><Link href="/earn" className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#20a651] px-7 py-4 font-bold text-white hover:bg-[#168441]">Start earning <ArrowRight className="h-4 w-4" /></Link></div></section>
      </main>
      <footer className="bg-[#101813] px-5 py-12 text-white sm:px-8"><div className="mx-auto flex max-w-[1224px] flex-col gap-10 sm:flex-row sm:items-end sm:justify-between"><div><Link href="/" className="text-2xl font-bold tracking-[-0.04em]"><span className="text-[#43c96a]">10mins</span>Delivery</Link><p className="mt-3 max-w-sm text-sm leading-6 text-white/55">Fast, secure local delivery for Rwanda’s customers, businesses and riders.</p></div><div className="flex flex-wrap gap-x-7 gap-y-3 text-sm font-semibold text-white/70"><Link href="/customer">Shop</Link><Link href="/customer/delivery">Send</Link><Link href="/earn">Earn</Link><Link href="/business">For businesses</Link></div></div><div className="mx-auto mt-10 max-w-[1224px] border-t border-white/10 pt-6 text-xs text-white/40">© 2026 10minsDelivery. Made to move Rwanda.</div></footer>
    </div>
  )
}

function ProductImage({ src, alt }: { src: string; alt: string }) { return <div className="relative aspect-square overflow-hidden rounded-[20px] bg-[#f0f1eb]"><Image src={src} alt={alt} fill sizes="110px" className="object-cover" /></div> }
function ProofCard({ icon, value, label }: { icon: ReactNode; value: string; label: string }) { return <div className="rounded-[20px] border border-white/10 bg-white/[0.07] p-6"><div className="text-[#83da98] [&_svg]:h-6 [&_svg]:w-6">{icon}</div><p className="mt-8 text-2xl font-bold">{value}</p><p className="mt-1 text-sm text-white/60">{label}</p></div> }
