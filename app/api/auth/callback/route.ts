import { NextRequest, NextResponse } from 'next/server'
import { appUrl, cookieOptions, createSession, exchangeCode, flowCookie, sessionCookie } from '@/lib/auth'
import { githubClient, regulationRepository, RequestError } from '@/lib/github'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  const state = request.nextUrl.searchParams.get('state')
  const origin = appUrl()
  let response: NextResponse
  try {
    if (!code || !state) throw new Error('OAuth callback is incomplete')
    const { token, maxAge } = await exchangeCode(state, code, request.cookies.get(flowCookie)?.value)
    const github = githubClient(token)
    const { data: user } = await github.users.getAuthenticated()
    await regulationRepository(github)
    response = NextResponse.redirect(new URL('/', origin))
    response.cookies.set(sessionCookie, createSession(token, user.login, maxAge), cookieOptions(maxAge))
  } catch (error) {
    const status = (error as { status?: number }).status
    const reason = error instanceof RequestError ? 'private' : status === 403 || status === 404 ? 'access' : 'oauth'
    response = NextResponse.redirect(new URL('/login?error=' + reason, origin))
  }
  response.cookies.set(flowCookie, '', cookieOptions(0))
  response.headers.set('Cache-Control', 'no-store')
  return response
}
