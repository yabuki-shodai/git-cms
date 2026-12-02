import 'server-only'
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export const sessionCookie = 'regulations_session'
export const flowCookie = 'regulations_oauth'
const flowSeconds = 600
const sessionSeconds = 7 * 60 * 60

type Session = { token: string; login: string; expires: number }
type Flow = { state: string; verifier: string; expires: number }

export function appUrl() {
  const url = new URL(process.env.APP_ORIGIN ?? 'http://localhost:3000')
  if (url.origin !== url.href.slice(0, -1) || url.username || url.password ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
    throw new Error('APP_ORIGIN must be an HTTPS origin or a loopback HTTP origin')
  }
  return url
}

function key() {
  const secret = process.env.SESSION_SECRET
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) throw new Error('SESSION_SECRET must be 32 random bytes in hex')
  return Buffer.from(secret, 'hex')
}
function seal(value: Session | Flow, purpose: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  cipher.setAAD(Buffer.from(purpose))
  return Buffer.concat([iv, cipher.update(JSON.stringify(value)), cipher.final(), cipher.getAuthTag()]).toString('base64url')
}
function open<T extends Session | Flow>(value: string | undefined, purpose: string): T | null {
  if (!value) return null
  try {
    const data = Buffer.from(value, 'base64url')
    const cipher = createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12))
    cipher.setAAD(Buffer.from(purpose))
    cipher.setAuthTag(data.subarray(-16))
    const parsed: T = JSON.parse(Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString())
    return Number.isFinite(parsed.expires) && parsed.expires > Date.now() ? parsed : null
  } catch {
    return null
  }
}

export function cookieOptions(maxAge: number) {
  return { httpOnly: true, secure: appUrl().protocol === 'https:', sameSite: 'lax' as const, path: '/', maxAge }
}

export async function getSession() {
  return open<Session>((await cookies()).get(sessionCookie)?.value, sessionCookie)
}

export function startFlow() {
  const client = process.env.GITHUB_CLIENT_ID
  if (!client || !process.env.GITHUB_CLIENT_SECRET) throw new Error('GitHub App credentials are missing')
  const flow = {
    state: randomBytes(32).toString('base64url'),
    verifier: randomBytes(32).toString('base64url'),
    expires: Date.now() + flowSeconds * 1000,
  }
  const url = new URL('https://github.com/login/oauth/authorize')
  url.search = new URLSearchParams({
    client_id: client, state: flow.state, redirect_uri: new URL('/api/auth/callback', appUrl()).href,
    code_challenge: createHash('sha256').update(flow.verifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString()
  return { url, cookie: seal(flow, flowCookie), options: cookieOptions(flowSeconds) }
}

export async function exchangeCode(state: string, code: string, cookie: string | undefined) {
  const flow = open<Flow>(cookie, flowCookie)
  if (!flow || !/^[A-Za-z0-9_-]{43}$/.test(state) ||
      !timingSafeEqual(Buffer.from(state), Buffer.from(flow.state))) throw new Error('Invalid OAuth state')
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GITHUB_CLIENT_ID ?? '', client_secret: process.env.GITHUB_CLIENT_SECRET ?? '',
      redirect_uri: new URL('/api/auth/callback', appUrl()).href, code, code_verifier: flow.verifier,
    }),
  })
  const data = await response.json()
  if (!response.ok || typeof data.access_token !== 'string' || !data.access_token.startsWith('ghu_')) {
    throw new Error('GitHub App user token exchange failed')
  }
  return { token: data.access_token as string, maxAge: Math.min(sessionSeconds, data.expires_in ?? sessionSeconds) }
}

export function createSession(token: string, login: string, maxAge: number) {
  return seal({ token, login, expires: Date.now() + maxAge * 1000 }, sessionCookie)
}

export function isSameOrigin(request: Request) {
  return request.headers.get('origin') === appUrl().origin
}
