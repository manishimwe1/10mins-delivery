export type AppRole =
  | "customer"
  | "delivery_partner"
  | "business_owner"
  | "admin"

export const ROLE_DESTINATIONS: Record<
  AppRole,
  { href: string; cta: string; navLabel: string }
> = {
  customer: {
    href: "/customer/delivery",
    cta: "Start a delivery",
    navLabel: "Send a delivery",
  },
  delivery_partner: {
    href: "/rider",
    cta: "Open rider dashboard",
    navLabel: "Rider dashboard",
  },
  business_owner: {
    href: "/business",
    cta: "Open business portal",
    navLabel: "Business portal",
  },
  admin: {
    href: "/admin",
    cta: "Open admin dashboard",
    navLabel: "Admin dashboard",
  },
}

