import { NextRequest, NextResponse } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { NEXTAUTH_SECRET } from '@/lib/auth-secret'

// Protect all IndOS API routes and the root app page.
// Public routes: /login, /api/auth/* (NextAuth), /api/health (Docker healthcheck)
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Setup endpoints are intentionally usable without a browser session only
  // during an approved one-time migration/seed window and with the shared
  // header token. Other setup requests must pass normal session auth.
  const isSetupRoute = pathname.startsWith('/api/setup/')
  const setupToken = req.headers.get('x-setup-token')
  const setupTokenMatches = Boolean(process.env.SETUP_TOKEN && setupToken === process.env.SETUP_TOKEN)
  const setupRequestAllowed = isSetupRoute && req.method === 'POST' && setupTokenMatches &&
    (pathname.endsWith('/seed') || (pathname.endsWith('/push-schema') && process.env.SETUP_SCHEMA_PUSH_ENABLED === 'true'))
  if (setupRequestAllowed) {
    return NextResponse.next()
  }

  // Get the session token from JWT
  const token = await getToken({
    req,
    secret: NEXTAUTH_SECRET,
  })

  // If authenticated, allow through
  if (token) {
    return NextResponse.next()
  }

  // Unauthenticated:
  // - API routes → 401 JSON
  // - Page routes → redirect to /login (relative, works in any iframe/proxy context)
  if (pathname.startsWith('/api/')) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED', message: 'Authentication required' },
      { status: 401 }
    )
  }

  // Use req.nextUrl.clone() which respects the Host header from the proxy
  const loginUrl = req.nextUrl.clone()
  loginUrl.pathname = '/login'
  loginUrl.search = ''
  loginUrl.searchParams.set('callbackUrl', pathname)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  // Protect everything EXCEPT: login page, NextAuth API, health check,
  // and static assets. Setup routes are included so only the explicit
  // header-token path above can bypass session auth.
  matcher: [
    '/((?!login|api/auth|api/health|api/metrics|_next/static|_next/image|favicon.ico|indos-logo.svg).*)',
  ],
}
