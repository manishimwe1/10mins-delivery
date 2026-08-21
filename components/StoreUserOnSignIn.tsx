"use client";

import { useEffect } from "react";
import { useConvexAuth, useMutation } from "convex/react";
import { useUser } from "@clerk/nextjs";
import { api } from "@/convex/_generated/api";

type ConvexRole = "customer";

// Map the signup account-type choice to the Convex schema role.
function toConvexRole(raw: unknown): ConvexRole | undefined {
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
  const { isLoaded, isSignedIn, user } = useUser();
  const storeUser = useMutation(api.users.store);

  useEffect(() => {
    if (!isAuthenticated || !isLoaded || !isSignedIn || !user) return;
    const role = toConvexRole(user?.unsafeMetadata?.role);
    const primaryEmail =
      user.primaryEmailAddress ??
      user.emailAddresses.find(
        (emailAddress) => emailAddress.id === user.primaryEmailAddressId
      );
    const name =
      user.fullName?.trim() ||
      [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
      primaryEmail?.emailAddress.split("@")[0];

    storeUser({
      ...(role ? { role } : {}),
      profile: {
        name,
        email: primaryEmail?.emailAddress,
        emailVerified: primaryEmail?.verification?.status === "verified",
        pictureUrl: user.imageUrl,
        phone: user.primaryPhoneNumber?.phoneNumber,
      },
    }).catch((error) => {
      console.error("Failed to sync user into Convex:", error);
    });
  }, [isAuthenticated, isLoaded, isSignedIn, user, storeUser]);

  return null;
}
