import { NextResponse } from 'next/server'
import { appUrl, cookieOptions, isSameOrigin, sessionCookie } from '@/lib/auth'

export function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 })
  const response = NextResponse.redirect(new URL('/login', appUrl()), 303)
  response.cookies.set(sessionCookie, '', cookieOptions(0))
  response.headers.set('Cache-Control', 'no-store')
  return response
}
