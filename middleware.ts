import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'

// Any of these routes require the visitor to be signed in.
const isProtectedRoute = createRouteMatcher([
  '/admin(.*)',
  '/customer(.*)',
  '/rider(.*)',
  '/business(.*)',
])

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) {
    const { userId } = await auth()
    if (!userId) {
      // Send signed-out users to the app's own login page,
      // remembering where they were trying to go.
      const loginUrl = new URL('/auth/login', req.url)
      loginUrl.searchParams.set('redirect_url', req.nextUrl.pathname)
      return NextResponse.redirect(loginUrl)
    }
  }
})

export const config = {
  matcher: [
    // Skip Next.js internals and all static files, unless found in search params
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    // Always run for API routes
    '/(api|trpc)(.*)',
  ],
}
