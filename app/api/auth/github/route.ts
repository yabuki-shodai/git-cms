import { NextResponse } from 'next/server'
import { flowCookie, startFlow } from '@/lib/auth'

export function GET(request: Request) {
  try {
    const flow = startFlow()
    const response = NextResponse.redirect(flow.url)
    response.cookies.set(flowCookie, flow.cookie, flow.options)
    response.headers.set('Cache-Control', 'no-store')
    return response
  } catch {
    return NextResponse.redirect(new URL('/login?error=configuration', request.url))
  }
}
