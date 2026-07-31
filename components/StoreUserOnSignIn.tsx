"use client";

import { useEffect } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import { useUser } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";

type ConvexRole = "customer" | "delivery_partner" | "admin";

// Map the signup account-type choice to the Convex schema role.
function toConvexRole(raw: unknown): ConvexRole | undefined {
  if (raw === "rider" || raw === "delivery_partner") return "delivery_partner";
  if (raw === "admin") return "admin";
  if (raw === "customer") return "customer";
  return undefined;
}

/**
 * Syncs the authenticated Clerk user into the Convex `users` table.
 * Mounted inside the Convex + Clerk provider; runs once auth is ready.
 * Renders nothing.
 */
export default function StoreUserOnSignIn() {
  const { isAuthenticated } = useConvexAuth();
  const { user } = useUser();
  const storeUser = useMutation(api.users.store);

  useEffect(() => {
    if (!isAuthenticated) return;
    const role = toConvexRole(user?.unsafeMetadata?.role);
    storeUser(role ? { role } : {}).catch((error) => {
      console.error("Failed to sync user into Convex:", error);
    });
  }, [isAuthenticated, user, storeUser]);

  return null;
}
